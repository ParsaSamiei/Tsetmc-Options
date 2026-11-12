import type { JobKind } from "@prisma/client";
import {
  ensureControl,
  readControl,
  setBlocked,
  setDesiredState,
  writeHeartbeat,
} from "@/lib/control";
import {
  blockedMessage,
  decideWorkerState,
  printProgress,
  processOneJob,
  type JobLoopContext,
} from "./worker";
import { claimNextJob, pendingJobCount } from "@/lib/queue";
import { freeDiskGb, isTehranMarketHours } from "@/lib/guards";
import {
  formatSchedule,
  isWithinSchedule,
  parseSchedule,
  type LocalWindow,
} from "@/lib/schedule";

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type WorkerRunOptions = {
  /** sets CrawlControl to RUNNING at launch, for use before the web UI exists */
  autostart: boolean;
  intervalMs: number;
  scheduleRaw: string;
  /** test hook: stop after N loops */
  maxLoops?: number;
  /**
   * Set by the CLI's signal handlers. The loop finishes the job in flight, claims nothing more and
   * returns with `stopped: "SIGNAL"` — the old behaviour printed "stopping" and kept crawling.
   */
  shouldStop?: () => boolean;
  /**
   * Runs once before the first claim: offline repair work (days an earlier run left uncleaned) that
   * must happen even when the queue is already empty and the crawl guards say pause. Failures are
   * logged, never fatal — the crawl itself is unaffected.
   */
  onStart?: () => Promise<void>;
  /**
   * Called when the queue drains after at least one job ran, so the Docker worker can finish the
   * pipeline (raw -> Tick -> Candle) without a second command. Failures here are logged, never
   * allowed to kill the loop: the crawl already succeeded.
   */
  onQueueDrained?: () => Promise<void>;
};

const POST_PROCESS_HEARTBEAT_MS = 10_000;

/**
 * Post-processing runs for tens of minutes with no job to claim, and the UI treats a heartbeat older
 * than 30 s as a dead worker (docs/07). Keep it fresh so a busy worker is not reported as stopped.
 */
async function withPostProcessHeartbeat<T>(
  ctx: JobLoopContext,
  task: () => Promise<T>,
): Promise<T> {
  const timer = setInterval(() => {
    void writeHeartbeat(ctx.prisma, {
      workerState: "POST_PROCESSING",
      currentJobKey: null,
    }).catch(() => undefined);
  }, POST_PROCESS_HEARTBEAT_MS);
  try {
    return await task();
  } finally {
    clearInterval(timer);
  }
}

/**
 * Run derived-data post-processing (raw -> Tick -> Candle), then the queue maintenance (re-plan,
 * histories, linking, empty-file retry) — even when post-processing fails. A failed clean or candle
 * rebuild is derived-data only: letting it skip the re-plan strands the daily histories this pass
 * fetched (they never become tick jobs) and coverage stalls "partial". Maintenance failures still
 * propagate to the caller's catch.
 */
export async function runDrainFinish<TPost, TMaint>(
  postProcess: () => Promise<TPost>,
  maintenance: () => Promise<TMaint>,
): Promise<{ postProcess: TPost | null; maintenance: TMaint }> {
  let post: TPost | null = null;
  try {
    post = await postProcess();
  } catch (error) {
    process.stderr.write(
      `post-processing failed (the crawl itself is safe): ${
        error instanceof Error ? error.message : String(error)
      }\n`,
    );
  }
  return { postProcess: post, maintenance: await maintenance() };
}

/**
 * The normal way to run the crawl: poll the `CrawlControl` row every few seconds, obey the
 * guards in order, run one job per iteration, keep the heartbeat fresh (docs/05).
 */
export async function runWorker(
  ctx: JobLoopContext,
  opts: WorkerRunOptions,
): Promise<{
  loops: number;
  blocked: boolean;
  stopped: string | null;
  schedule: string;
}> {
  const schedule: LocalWindow[] = parseSchedule(opts.scheduleRaw);
  await ensureControl(ctx.prisma, ctx.kinds);
  if (opts.autostart) await setDesiredState(ctx.prisma, "RUNNING");

  if (opts.onStart) {
    try {
      await withPostProcessHeartbeat(ctx, opts.onStart);
    } catch (error) {
      process.stderr.write(
        `startup post-processing failed (the crawl itself is safe): ${
          error instanceof Error ? error.message : String(error)
        }\n`,
      );
    }
  }

  let loops = 0;
  let ranSinceDrain = 0;
  while (opts.maxLoops === undefined || loops < opts.maxLoops) {
    loops += 1;
    if (opts.shouldStop?.()) {
      return {
        loops,
        blocked: false,
        stopped: "SIGNAL",
        schedule: formatSchedule(schedule),
      };
    }
    const control = await readControl(ctx.prisma);
    if (!control) {
      await writeHeartbeat(ctx.prisma, {
        workerState: "IDLE_QUEUE",
        currentJobKey: null,
      });
      await sleep(opts.intervalMs);
      continue;
    }

    const decision = decideWorkerState({
      blocked: control.blocked,
      blockedReason: control.blockedReason,
      desiredState: control.desiredState,
      diskFreeGb: freeDiskGb(ctx.rawRoot),
      minFreeDiskGb: ctx.minFreeDiskGb,
      marketHours: isTehranMarketHours(),
      inSchedule: isWithinSchedule(schedule),
    });

    await writeHeartbeat(ctx.prisma, {
      workerState: decision.state,
      currentJobKey: null,
    });

    if (decision.state === "BLOCKED") {
      process.stderr.write(
        `${blockedMessage({ consecutiveBlocked: 0, blocked: true, reason: decision.reason ?? "blocked" })}\n`,
      );
      return {
        loops,
        blocked: true,
        stopped: "BLOCKED",
        schedule: formatSchedule(schedule),
      };
    }

    if (!decision.shouldRun) {
      await sleep(opts.intervalMs);
      continue;
    }

    const job = await claimNextJob(
      ctx.prisma,
      allowedKinds(ctx.kinds, control.kinds),
    );
    if (!job) {
      await writeHeartbeat(ctx.prisma, {
        workerState: "IDLE_QUEUE",
        currentJobKey: null,
      });
      await sleep(opts.intervalMs);
      continue;
    }

    await writeHeartbeat(ctx.prisma, {
      workerState: "RUNNING",
      currentJobKey: job.key,
    });
    const result = await processOneJob(ctx, job);
    const pending = await pendingJobCount(ctx.prisma, ctx.kinds);
    printProgress(ctx, result.line, pending);
    if (result.line.outcome === "DONE") ranSinceDrain += 1;

    if (pending === 0 && ranSinceDrain > 0 && opts.onQueueDrained) {
      ranSinceDrain = 0;
      try {
        await withPostProcessHeartbeat(ctx, opts.onQueueDrained);
      } catch (error) {
        process.stderr.write(
          `post-processing failed (the crawl itself is safe): ${
            error instanceof Error ? error.message : String(error)
          }\n`,
        );
      }
    }

    if (result.blocked) {
      await setBlocked(
        ctx.prisma,
        ctx.circuit.reason ?? "TSETMC refused the crawler",
      );
      process.stderr.write(`${blockedMessage(ctx.circuit)}\n`);
      return {
        loops,
        blocked: true,
        stopped: "BLOCKED",
        schedule: formatSchedule(schedule),
      };
    }
  }

  return {
    loops,
    blocked: false,
    stopped: null,
    schedule: formatSchedule(schedule),
  };
}

/** The control row limits which kinds this worker may process; empty means all of them. */
export function allowedKinds(
  configured: JobKind[],
  fromControl: JobKind[] | null,
): JobKind[] {
  if (!fromControl || fromControl.length === 0) return configured;
  return configured.filter((kind) => fromControl.includes(kind));
}
