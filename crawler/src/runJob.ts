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
 * Hangs are server stalls, not slow files. Across 13,181 large (>=10 KB) tick responses the p99
 * was 459 ms and only 0.02% took over 5 s, yet 20 s retry timeouts consumed ~90% of the crawl's
 * wall-clock. Both budgets are therefore short: the first attempt gets firstTimeoutMs and a retry
 * gets retryTimeoutMs. A genuinely slow file that exceeds its budget is aborted and retried (up to
 * MAX_ATTEMPTS), which the logs show succeeds quickly. An undefined budget falls back to the
 * fetcher's uniform REQUEST_TIMEOUT_MS.
 */
export function attemptTimeoutMs(
  attempts: number,
  firstTimeoutMs: number | undefined,
  retryTimeoutMs: number | undefined,
): number | undefined {
  return attempts <= 1 ? firstTimeoutMs : retryTimeoutMs;
}

/** One claimed job, one unit of work. Everything I/O-heavy lives behind this call. */
export function buildJobRunner(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  baseUrl: string;
  fetch: FetchFn;
  firstTimeoutMs?: number;
  retryTimeoutMs?: number;
  offline: boolean;
  dryRun: boolean;
}): JobRunner {
  return async (job) => {
    const fetch: FetchFn = (url) =>
      opts.fetch(url, {
        timeoutMs: attemptTimeoutMs(
          job.attempts,
          opts.firstTimeoutMs,
          opts.retryTimeoutMs,
        ),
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
