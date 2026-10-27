import type { JobKind, JobStatus, PrismaClient } from "@prisma/client";
import { backoffMs } from "@/lib/backoff";
import { yyyymmddToUtcDate } from "@/lib/dates";
import { dailyJobKey, ticksJobKey, type PlannedTickJob } from "@/lib/plan";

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
