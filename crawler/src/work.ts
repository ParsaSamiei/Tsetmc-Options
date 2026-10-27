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
};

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

  let loops = 0;
  while (opts.maxLoops === undefined || loops < opts.maxLoops) {
    loops += 1;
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
