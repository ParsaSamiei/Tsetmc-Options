import type { JobKind, JobStatus, PrismaClient } from "@prisma/client";
import { backoffMs } from "@/lib/backoff";
import { eachYyyymmdd, formatYyyymmdd, yyyymmddToUtcDate } from "@/lib/dates";
import { env } from "@/lib/env";
import {
  crawlEta,
  dailyJobKey,
  ticksJobKey,
  type PlannedTickJob,
} from "@/lib/plan";

/** ETA rate follows the configured request delay, not a hard-coded ceiling. */
function configuredReqPerSec(): number {
  return 1000 / env().REQUEST_DELAY_MS;
}

export function discoverJobKey(yyyymmdd: string): string {
  return `DISCOVER_DAY:${yyyymmdd}`;
}

export function infoJobKey(insCode: string): string {
  return `INSTRUMENT_INFO:${insCode}`;
}

export async function enqueueDiscoverDays(
  prisma: PrismaClient,
  days: string[],
): Promise<number> {
  if (days.length === 0) return 0;
  const result = await prisma.crawlJob.createMany({
    data: days.map((day) => ({
      key: discoverJobKey(day),
      kind: "DISCOVER_DAY" as JobKind,
      date: yyyymmddToUtcDate(day),
    })),
    skipDuplicates: true,
  });
  return result.count;
}

export async function enqueueDailyJobs(
  prisma: PrismaClient,
  insCodes: string[],
): Promise<number> {
  const unique = [...new Set(insCodes)];
  if (unique.length === 0) return 0;
  const result = await prisma.crawlJob.createMany({
    data: unique.map((insCode) => ({
      key: dailyJobKey(insCode),
      kind: "DAILY_HISTORY" as JobKind,
      insCode,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

/**
 * A daily-history job is per contract and never expires: one response carries the whole series, so
 * a job that is already DONE would otherwise keep the contract's data frozen at the day it ran.
 * Asking for the range again therefore re-queues what finished; pending and failed jobs are left
 * exactly as they are, so a backoff or a block is not papered over.
 */
export async function refreshFinishedDailyJobs(
  prisma: PrismaClient,
  insCodes: string[],
): Promise<number> {
  const unique = [...new Set(insCodes)];
  if (unique.length === 0) return 0;
  const result = await prisma.crawlJob.updateMany({
    where: {
      kind: "DAILY_HISTORY",
      insCode: { in: unique },
      status: { in: ["DONE", "SKIPPED"] },
    },
    data: { status: "PENDING", nextRunAt: new Date(), lastError: null },
  });
  return result.count;
}

/**
 * A tick file the site answered with `{"tradeHistory":[]}` on a day its own daily bar says traded is a
 * transient upstream answer, not a fact about the day: the same URL served the full history when asked
 * again. Re-queue those contract-days so the next drain asks once more. `attempts` bounds it — a day
 * that really is empty stops being retried after `maxAttempts` — and the `MISMATCH` report stays
 * visible while the question is open.
 */
export async function requeueEmptyTickJobs(
  prisma: PrismaClient,
  maxAttempts = 3,
): Promise<number> {
  const empty = await prisma.qualityReport.findMany({
    where: { status: "MISMATCH", ticksParsed: 0, dailyTradeCount: { gt: 0 } },
    select: { date: true, instrument: { select: { insCode: true } } },
    take: 2000,
  });
  if (empty.length === 0) return 0;
  const keys = empty.map((row) =>
    ticksJobKey(row.instrument.insCode, formatYyyymmdd(row.date)),
  );
  const jobs = await prisma.crawlJob.findMany({
    where: {
      key: { in: keys },
      status: { in: ["DONE", "SKIPPED"] },
      attempts: { lt: maxAttempts },
    },
    select: { id: true },
  });
  if (jobs.length === 0) return 0;
  const result = await prisma.crawlJob.updateMany({
    where: { id: { in: jobs.map((job) => job.id) } },
    data: { status: "PENDING", nextRunAt: new Date(), lastError: null },
  });
  return result.count;
}

export async function enqueueTickJobs(
  prisma: PrismaClient,
  jobs: PlannedTickJob[],
): Promise<number> {
  if (jobs.length === 0) return 0;
  const result = await prisma.crawlJob.createMany({
    data: jobs.map((job) => ({
      key: ticksJobKey(job.insCode, job.yyyymmdd),
      kind: "TICKS" as JobKind,
      insCode: job.insCode,
      date: yyyymmddToUtcDate(job.yyyymmdd),
    })),
    skipDuplicates: true,
  });
  return result.count;
}

export async function enqueueInfoJobs(
  prisma: PrismaClient,
  insCodes: string[],
): Promise<number> {
  const unique = [...new Set(insCodes)];
  if (unique.length === 0) return 0;
  const result = await prisma.crawlJob.createMany({
    data: unique.map((insCode) => ({
      key: infoJobKey(insCode),
      kind: "INSTRUMENT_INFO" as JobKind,
      insCode,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

/** Every daily bar with trades becomes one tick job; this is what a crawl range costs. */
export async function loadTickJobsFromDb(
  prisma: PrismaClient,
  range?: { from?: string; to?: string; insCode?: string },
): Promise<PlannedTickJob[]> {
  const from = range?.from ? yyyymmddToUtcDate(range.from) : undefined;
  const to = range?.to ? yyyymmddToUtcDate(range.to) : undefined;
  const bars = await prisma.dailyBar.findMany({
    where: {
      tradeCount: { gt: 0 },
      ...(from || to
        ? {
            date: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(range?.insCode ? { instrument: { insCode: range.insCode } } : {}),
    },
    include: { instrument: { select: { insCode: true } } },
    orderBy: [{ instrumentId: "asc" }, { date: "asc" }],
  });
  return bars.map((bar) => ({
    insCode: bar.instrument.insCode,
    yyyymmdd: formatYyyymmdd(bar.date),
  }));
}

export async function planTickJobs(
  prisma: PrismaClient,
  opts: {
    from?: string;
    to?: string;
    insCode?: string;
    limit?: number;
    dryRun: boolean;
  },
): Promise<{
  planned: number;
  enqueued: number;
  eta: ReturnType<typeof crawlEta>;
  sample: PlannedTickJob[];
}> {
  let jobs = await loadTickJobsFromDb(prisma, {
    from: opts.from,
    to: opts.to,
    insCode: opts.insCode,
  });
  if (opts.limit) jobs = jobs.slice(0, opts.limit);
  const enqueued = opts.dryRun ? 0 : await enqueueTickJobs(prisma, jobs);
  return {
    planned: jobs.length,
    enqueued,
    eta: crawlEta(jobs.length, configuredReqPerSec()),
    sample: jobs.slice(0, 8),
  };
}

/** The three kinds the crawl page may queue. `INSTRUMENT_INFO` follows a discover day by itself. */
export type EnqueueKind = "DISCOVER_DAY" | "DAILY_HISTORY" | "TICKS";

export type EnqueueCounts = Record<EnqueueKind, number>;

/**
 * The `n` newest days that actually traded, collapsed into one calendar range. Days with no trades
 * are skipped, which is what "the last 10 days of data" means for a market closed Thursday and
 * Friday — a calendar window of 10 days would silently be only 7 of them.
 */
export async function recentTradingDays(
  prisma: PrismaClient,
  n: number,
): Promise<{ from: string; to: string } | null> {
  const days = await prisma.$queryRaw<{ date: Date }[]>`
    SELECT DISTINCT date FROM "DailyBar"
    WHERE "tradeCount" > 0
    ORDER BY date DESC
    LIMIT ${Math.max(1, Math.floor(n))}
  `;
  if (days.length === 0) return null;
  const yyyymmdd = days.map((row) => formatYyyymmdd(row.date));
  return { from: yyyymmdd[yyyymmdd.length - 1], to: yyyymmdd[0] };
}

/**
 * Queue a date range, or price it without writing when `dryRun` is set.
 *
 * The price is the work the queue will take, not the work the range covers. Ticket jobs keep their
 * key once they exist, so queueing a range that is already crawled adds nothing, and quoting its
 * bars instead told the page that a fully covered range cost 5,855 jobs and an hour. The two modes
 * still agree: both count insertions plus the daily refresh, so the number the page confirms with is
 * the number of jobs that actually appear.
 */
export async function enqueueRange(
  prisma: PrismaClient,
  opts: { kinds: EnqueueKind[]; from: string; to: string; dryRun: boolean },
): Promise<{
  counts: EnqueueCounts;
  total: number;
  eta: ReturnType<typeof crawlEta>;
  /** daily-history jobs re-queued because they had already finished */
  refreshed: number;
}> {
  const counts: EnqueueCounts = { DISCOVER_DAY: 0, DAILY_HISTORY: 0, TICKS: 0 };
  const range = {
    gte: yyyymmddToUtcDate(opts.from),
    lte: yyyymmddToUtcDate(opts.to),
  };
  let refreshed = 0;

  if (opts.kinds.includes("DISCOVER_DAY")) {
    const days = eachYyyymmdd(opts.from, opts.to);
    if (opts.dryRun) {
      const existing = await prisma.crawlJob.count({
        where: { kind: "DISCOVER_DAY", date: range },
      });
      counts.DISCOVER_DAY = Math.max(0, days.length - existing);
    } else {
      counts.DISCOVER_DAY = await enqueueDiscoverDays(prisma, days);
    }
  }

  if (opts.kinds.includes("DAILY_HISTORY")) {
    // Daily history jobs are per contract, so the date range only picks the contracts to refresh.
    const codes = (
      await prisma.instrument.findMany({
        where: { optionType: { not: null } },
        select: { insCode: true },
      })
    ).map((row) => row.insCode);
    if (opts.dryRun) {
      counts.DAILY_HISTORY = await countDailyToQueue(prisma, codes);
    } else {
      const added = await enqueueDailyJobs(prisma, codes);
      refreshed = await refreshFinishedDailyJobs(prisma, codes);
      counts.DAILY_HISTORY = added + refreshed;
    }
  }

  if (opts.kinds.includes("TICKS")) {
    const jobs = await loadTickJobsFromDb(prisma, {
      from: opts.from,
      to: opts.to,
    });
    if (opts.dryRun) {
      const existing = await prisma.crawlJob.count({
        where: { kind: "TICKS", date: range },
      });
      counts.TICKS = Math.max(0, jobs.length - existing);
    } else {
      counts.TICKS = await enqueueTickJobs(prisma, jobs);
    }
  }

  const total = counts.DISCOVER_DAY + counts.DAILY_HISTORY + counts.TICKS;
  return {
    counts,
    total,
    eta: crawlEta(total, configuredReqPerSec()),
    refreshed,
  };
}

/**
 * What a daily-history pass would add: every option contract gets a job key, and a finished key is
 * reset to PENDING, so only the jobs already waiting or backing off stay untouched.
 */
export async function countDailyToQueue(
  prisma: PrismaClient,
  insCodes: string[],
): Promise<number> {
  const unique = [...new Set(insCodes)];
  if (unique.length === 0) return 0;
  const untouched = await prisma.crawlJob.findMany({
    where: {
      kind: "DAILY_HISTORY",
      insCode: { in: unique },
      status: { notIn: ["DONE", "SKIPPED"] },
    },
    select: { insCode: true },
  });
  return unique.length - untouched.length;
}

export async function resetStaleRunning(prisma: PrismaClient): Promise<number> {
  const result = await prisma.crawlJob.updateMany({
    where: { status: "RUNNING" },
    data: { status: "PENDING" },
  });
  return result.count;
}

export async function claimJob(
  prisma: PrismaClient,
  kind: JobKind,
  insCode?: string,
): Promise<{
  id: number;
  key: string;
  kind: JobKind;
  insCode: string | null;
  date: Date | null;
  attempts: number;
} | null> {
  for (let i = 0; i < 5; i += 1) {
    const next = await prisma.crawlJob.findFirst({
      where: {
        kind,
        status: "PENDING",
        nextRunAt: { lte: new Date() },
        ...(insCode ? { insCode } : {}),
      },
      orderBy: [{ nextRunAt: "asc" }, { id: "asc" }],
    });
    if (!next) return null;
    const claimed = await prisma.crawlJob.updateMany({
      where: { id: next.id, status: "PENDING" },
      data: { status: "RUNNING", attempts: { increment: 1 } },
    });
    if (claimed.count === 1) {
      return {
        id: next.id,
        key: next.key,
        kind: next.kind,
        insCode: next.insCode,
        date: next.date,
        attempts: next.attempts + 1,
      };
    }
  }
  return null;
}

/**
 * Claim the next ready job of any allowed kind. `crawl` and `work` both use this; the
 * per-kind loops above stay for the registry commands.
 */
export async function claimNextJob(
  prisma: PrismaClient,
  kinds: JobKind[],
): Promise<{
  id: number;
  key: string;
  kind: JobKind;
  insCode: string | null;
  date: Date | null;
  attempts: number;
} | null> {
  if (kinds.length === 0) return null;
  for (let i = 0; i < 5; i += 1) {
    const next = await prisma.crawlJob.findFirst({
      where: {
        kind: { in: kinds },
        status: "PENDING",
        nextRunAt: { lte: new Date() },
      },
      orderBy: [{ nextRunAt: "asc" }, { id: "asc" }],
    });
    if (!next) return null;
    const claimed = await prisma.crawlJob.updateMany({
      where: { id: next.id, status: "PENDING" },
      data: { status: "RUNNING", attempts: { increment: 1 } },
    });
    if (claimed.count === 1) {
      return {
        id: next.id,
        key: next.key,
        kind: next.kind,
        insCode: next.insCode,
        date: next.date,
        attempts: next.attempts + 1,
      };
    }
  }
  return null;
}

export async function pendingJobCount(
  prisma: PrismaClient,
  kinds: JobKind[],
): Promise<number> {
  return prisma.crawlJob.count({
    where: { status: { in: ["PENDING", "RUNNING"] }, kind: { in: kinds } },
  });
}

export async function recentFailures(prisma: PrismaClient, limit = 20) {
  return prisma.crawlJob.findMany({
    where: { status: "FAILED", lastError: { not: null } },
    orderBy: [{ finishedAt: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      key: true,
      kind: true,
      httpStatus: true,
      lastError: true,
      attempts: true,
      finishedAt: true,
    },
  });
}

export async function completeJob(
  prisma: PrismaClient,
  id: number,
  httpStatus: number | null,
  status: Extract<JobStatus, "DONE" | "SKIPPED"> = "DONE",
): Promise<void> {
  await prisma.crawlJob.update({
    where: { id },
    data: {
      status,
      httpStatus,
      finishedAt: new Date(),
      lastError: null,
    },
  });
}

export async function failJob(
  prisma: PrismaClient,
  id: number,
  attempts: number,
  maxAttempts: number,
  httpStatus: number | null,
  lastError: string,
): Promise<"PENDING" | "FAILED"> {
  if (attempts < maxAttempts) {
    await prisma.crawlJob.update({
      where: { id },
      data: {
        status: "PENDING",
        httpStatus,
        lastError,
        nextRunAt: new Date(Date.now() + backoffMs(attempts, 0)),
      },
    });
    return "PENDING";
  }
  await prisma.crawlJob.update({
    where: { id },
    data: {
      status: "FAILED",
      httpStatus,
      lastError,
      finishedAt: new Date(),
    },
  });
  return "FAILED";
}

export async function jobCounts(prisma: PrismaClient) {
  const groups = await prisma.crawlJob.groupBy({
    by: ["kind", "status"],
    _count: true,
  });
  return groups.map((row) => ({
    kind: row.kind,
    status: row.status,
    count: row._count,
  }));
}
