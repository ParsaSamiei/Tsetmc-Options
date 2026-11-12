import type { JobKind, PrismaClient } from "@prisma/client";
import { formatYyyymmdd } from "@/lib/dates";
import { processDaily } from "./daily";
import { processDiscoverDay } from "./discover";
import { CrawlError } from "./errors";
import type { FetchFn } from "./http";
import { processInfo } from "./info";
import { processTicksDay } from "./ticks";

export type ClaimedJob = {
  id: number;
  key: string;
  kind: JobKind;
  insCode: string | null;
  date: Date | null;
  attempts: number;
};

export type JobRunner = (
  job: ClaimedJob,
) => Promise<{ httpStatus: number; bytes: number; skipped?: boolean }>;

function yyyymmddOf(date: Date | null): string {
  if (!date) throw new CrawlError("retryable", 0, "job has no date");
  return formatYyyymmdd(date);
}

/**
 * Hangs are server stalls, not slow files: 350 of 363 observed timeouts were first attempts,
 * and a retry almost never hangs again. The first attempt therefore gets a short budget; a
 * retry keeps the fetcher's full default so large tick files that legitimately need 10–20 s
 * still complete instead of being aborted on every attempt.
 */
export function attemptTimeoutMs(
  attempts: number,
  firstTimeoutMs: number | undefined,
): number | undefined {
  return attempts <= 1 ? firstTimeoutMs : undefined;
}

/** One claimed job, one unit of work. Everything I/O-heavy lives behind this call. */
export function buildJobRunner(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  baseUrl: string;
  fetch: FetchFn;
  firstTimeoutMs?: number;
  offline: boolean;
  dryRun: boolean;
}): JobRunner {
  return async (job) => {
    const fetch: FetchFn = (url) =>
      opts.fetch(url, {
        timeoutMs: attemptTimeoutMs(job.attempts, opts.firstTimeoutMs),
      });
    if (job.kind === "DISCOVER_DAY") {
      const yyyymmdd = yyyymmddOf(job.date);
      const result = await processDiscoverDay({
        prisma: opts.prisma,
        rawRoot: opts.rawRoot,
        yyyymmdd,
        offline: opts.offline,
        dryRun: opts.dryRun,
        fetch,
        baseUrl: opts.baseUrl,
      });
      return { httpStatus: result.httpStatus, bytes: 0 };
    }

    if (job.kind === "INSTRUMENT_INFO") {
      if (!job.insCode)
        throw new CrawlError("retryable", 0, "info job has no insCode");
      const result = await processInfo({
        prisma: opts.prisma,
        rawRoot: opts.rawRoot,
        insCode: job.insCode,
        offline: opts.offline,
        dryRun: opts.dryRun,
        fetch,
        baseUrl: opts.baseUrl,
      });
      return {
        httpStatus: result.httpStatus,
        bytes: 0,
        skipped: result.kind === "SKIPPED_NO_RAW",
      };
    }

    if (job.kind === "DAILY_HISTORY") {
      if (!job.insCode)
        throw new CrawlError("retryable", 0, "daily job has no insCode");
      const result = await processDaily({
        prisma: opts.prisma,
        rawRoot: opts.rawRoot,
        insCode: job.insCode,
        offline: opts.offline,
        dryRun: opts.dryRun,
        fetch,
        baseUrl: opts.baseUrl,
      });
      return {
        httpStatus: result.httpStatus,
        bytes: result.bytes,
        skipped: result.kind === "SKIPPED_NO_RAW",
      };
    }

    if (!job.insCode)
      throw new CrawlError("retryable", 0, "ticks job has no insCode");
    const result = await processTicksDay({
      prisma: opts.prisma,
      rawRoot: opts.rawRoot,
      insCode: job.insCode,
      yyyymmdd: yyyymmddOf(job.date),
      dryRun: opts.dryRun,
      fetch,
      baseUrl: opts.baseUrl,
    });
    return { httpStatus: result.httpStatus, bytes: result.bytes };
  };
}
