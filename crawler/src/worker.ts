import type { JobKind, PrismaClient } from "@prisma/client";
import { formatYyyymmdd } from "@/lib/dates";
import { completeJob, failJob, pendingJobCount } from "@/lib/queue";
import {
  appendCrawlLog,
  createMetrics,
  recordOutcome,
  snapshot,
  type JobLogLine,
  type Metrics,
} from "@/lib/crawlLog";
import { asCrawlError, CrawlError } from "./errors";
import {
  freeDiskGb,
  isTehranMarketHours,
  noteOutcome,
  type CircuitState,
} from "@/lib/guards";
import { isWithinSchedule, type LocalWindow } from "@/lib/schedule";
import { tickFileIsUsable } from "./ticks";
import type { ClaimedJob, JobRunner } from "./runJob";

export type WorkerState =
  | "RUNNING"
  | "PAUSED"
  | "IDLE_SCHEDULE"
  | "IDLE_MARKET_HOURS"
  | "BLOCKED"
  | "DISK_LOW";

export type WorkerDecision = {
  state: WorkerState;
  shouldRun: boolean;
  reason: string | null;
};

/**
 * Guard order from docs/05: blocked, desired state, disk, Tehran market hours, local schedule.
 * Pure so the ordering is testable without a database.
 */
export function decideWorkerState(input: {
  blocked: boolean;
  blockedReason?: string | null;
  desiredState: "RUNNING" | "PAUSED";
  diskFreeGb: number;
  minFreeDiskGb: number;
  marketHours: boolean;
  inSchedule: boolean;
}): WorkerDecision {
  if (input.blocked) {
    return {
      state: "BLOCKED",
      shouldRun: false,
      reason: input.blockedReason ?? "blocked",
    };
  }
  if (input.desiredState === "PAUSED") {
    return { state: "PAUSED", shouldRun: false, reason: "paused from the UI" };
  }
  if (input.diskFreeGb < input.minFreeDiskGb) {
    return {
      state: "DISK_LOW",
      shouldRun: false,
      reason: `${input.diskFreeGb.toFixed(1)} GB free, need ${input.minFreeDiskGb}`,
    };
  }
  if (input.marketHours) {
    return {
      state: "IDLE_MARKET_HOURS",
      shouldRun: false,
      reason: "Tehran market hours 09:00-12:30",
    };
  }
  if (!input.inSchedule) {
    return {
      state: "IDLE_SCHEDULE",
      shouldRun: false,
      reason: "outside CRAWL_SCHEDULE window",
    };
  }
  return { state: "RUNNING", shouldRun: true, reason: null };
}

export type JobLoopContext = {
  prisma: PrismaClient;
  rawRoot: string;
  logDir: string;
  kinds: JobKind[];
  runner: JobRunner;
  circuit: CircuitState;
  metrics: Metrics;
  maxAttempts: number;
  minFreeDiskGb: number;
  quiet: boolean;
};

export type LoopResult = {
  line: JobLogLine;
  circuit: CircuitState;
  blocked: boolean;
};

function logLine(base: Omit<JobLogLine, "at">): JobLogLine {
  return { ...base, at: new Date().toISOString() };
}

/**
 * Run exactly one claimed job: skip the request when the raw file is already on disk,
 * otherwise fetch, store, and record the attempt. Never throws for job failures —
 * only a tripped circuit breaker surfaces (as `blocked` on the result).
 */
export async function processOneJob(
  ctx: JobLoopContext,
  job: ClaimedJob,
): Promise<LoopResult> {
  const started = Date.now();

  if (job.kind === "TICKS" && job.insCode && job.date) {
    const already = await tickFileIsUsable(
      ctx.prisma,
      ctx.rawRoot,
      job.insCode,
      formatYyyymmdd(job.date),
    );
    if (already) {
      await completeJob(ctx.prisma, job.id, 200);
      const line = logLine({
        key: job.key,
        kind: job.kind,
        outcome: "DONE",
        httpStatus: 200,
        bytes: 0,
        durationMs: Date.now() - started,
        attempt: job.attempts,
      });
      appendCrawlLog(ctx.logDir, line);
      recordOutcome(ctx.metrics, "DONE", 0);
      ctx.circuit = noteOutcome(ctx.circuit, "ok");
      return { line, circuit: ctx.circuit, blocked: false };
    }
  }

  try {
    const result = await ctx.runner(job);
    const skipped = result.skipped === true;
    await completeJob(
      ctx.prisma,
      job.id,
      result.httpStatus,
      skipped ? "SKIPPED" : "DONE",
    );
    const outcome = skipped ? "SKIPPED" : "DONE";
    const line = logLine({
      key: job.key,
      kind: job.kind,
      outcome,
      httpStatus: result.httpStatus,
      bytes: result.bytes,
      durationMs: Date.now() - started,
      attempt: job.attempts,
    });
    appendCrawlLog(ctx.logDir, line);
    recordOutcome(ctx.metrics, outcome, result.bytes);
    ctx.circuit = noteOutcome(ctx.circuit, "ok");
    return { line, circuit: ctx.circuit, blocked: false };
  } catch (error) {
    const crawlError =
      error instanceof CrawlError ? error : asCrawlError(error);
    const nextStatus = await failJob(
      ctx.prisma,
      job.id,
      job.attempts,
      ctx.maxAttempts,
      crawlError.httpStatus,
      crawlError.message,
    );
    const outcome = nextStatus === "FAILED" ? "FAILED" : "RETRY";
    const line = logLine({
      key: job.key,
      kind: job.kind,
      outcome,
      httpStatus: crawlError.httpStatus,
      bytes: 0,
      durationMs: Date.now() - started,
      attempt: job.attempts,
      error: crawlError.message,
    });
    appendCrawlLog(ctx.logDir, line);
    recordOutcome(ctx.metrics, outcome, 0);
    ctx.circuit = noteOutcome(
      ctx.circuit,
      crawlError.kind === "blocked" ? "blocked" : "retryable",
      crawlError.kind === "blocked"
        ? `HTTP ${crawlError.httpStatus} from ${job.key}`
        : undefined,
    );
    return { line, circuit: ctx.circuit, blocked: ctx.circuit.blocked };
  }
}

export function createLoopContext(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  logDir: string;
  kinds: JobKind[];
  runner: JobRunner;
  maxAttempts: number;
  minFreeDiskGb: number;
  quiet?: boolean;
}): JobLoopContext {
  return {
    prisma: opts.prisma,
    rawRoot: opts.rawRoot,
    logDir: opts.logDir,
    kinds: opts.kinds,
    runner: opts.runner,
    circuit: { consecutiveBlocked: 0, blocked: false },
    metrics: createMetrics(),
    maxAttempts: opts.maxAttempts,
    minFreeDiskGb: opts.minFreeDiskGb,
    quiet: opts.quiet ?? false,
  };
}

export function printProgress(
  ctx: JobLoopContext,
  line: JobLogLine,
  pending: number,
): void {
  if (ctx.quiet) return;
  const snap = snapshot(ctx.metrics, pending);
  process.stdout.write(
    `${line.key} ${line.outcome} http=${line.httpStatus} bytes=${line.bytes}` +
      `  pending=${pending} rate=${snap.requestsPerMinute}/min avg=${snap.avgBytesPerResponse}B\n`,
  );
}

export function blockedMessage(circuit: CircuitState): string {
  return (
    `BLOCKED: ${circuit.reason ?? "TSETMC refused us"}. ` +
    "The crawl stopped. Tell the course mentor; do not retry aggressively, " +
    "and never use proxies or IP rotation."
  );
}

/** `crawl` mode: run until the queue is empty, the limit is hit, or the breaker trips. */
export async function runPendingJobs(
  ctx: JobLoopContext,
  opts: {
    claim: () => Promise<ClaimedJob | null>;
    limit: number;
    ignoreMarketHours: boolean;
    schedule: LocalWindow[];
  },
): Promise<{ processed: number; failed: number; blocked: boolean }> {
  let processed = 0;
  let failed = 0;
  let blocked = false;

  while (processed < opts.limit) {
    const decision = decideWorkerState({
      blocked: ctx.circuit.blocked,
      blockedReason: ctx.circuit.reason,
      desiredState: "RUNNING",
      diskFreeGb: freeDiskGb(ctx.rawRoot),
      minFreeDiskGb: ctx.minFreeDiskGb,
      marketHours: !opts.ignoreMarketHours && isTehranMarketHours(),
      inSchedule: isWithinSchedule(opts.schedule),
    });
    if (decision.state === "BLOCKED") {
      blocked = true;
      break;
    }
    if (!decision.shouldRun) {
      process.stderr.write(`guard ${decision.state}: ${decision.reason}\n`);
      break;
    }

    const job = await opts.claim();
    if (!job) break;
    const result = await processOneJob(ctx, job);
    if (result.line.outcome === "DONE" || result.line.outcome === "SKIPPED")
      processed += 1;
    else failed += 1;
    const pending = await pendingJobCount(ctx.prisma, ctx.kinds);
    printProgress(ctx, result.line, pending);
    if (result.blocked) {
      blocked = true;
      break;
    }
  }

  return { processed, failed, blocked };
}
