import type { JobKind, PrismaClient } from "@prisma/client";
import { env } from "@/lib/env";
import {
  ALL_JOB_KINDS,
  clearBlocked,
  ensureControl,
  isWorkerAlive,
  readControl,
  setDesiredState,
  type ControlState,
} from "@/lib/control";
import {
  readRecentCrawlLog,
  snapshotFromLines,
  type JobLogLine,
} from "@/lib/crawlLog";
import { freeDiskGb } from "@/lib/guards";
import { parseSchedule, formatSchedule } from "@/lib/schedule";
import { jobCounts, pendingJobCount, recentFailures } from "@/lib/queue";
import {
  parsePostProgress,
  postEtaSec,
  type PostStage,
} from "@/lib/postProgress";
import { buildCrawlProgress, type CrawlProgress } from "@/lib/crawlProgress";

export type CrawlStatus = {
  control: {
    desiredState: "RUNNING" | "PAUSED";
    workerState: string | null;
    currentJobKey: string | null;
    heartbeatAt: string | null;
    workerAlive: boolean;
    blocked: boolean;
    blockedReason: string | null;
    kinds: JobKind[];
    /** Pace of the offline clean/candle rebuild, with per-stage and overall ETA in seconds. */
    postProgress: {
      stage: PostStage;
      startedAt: string;
      updatedAt: string;
      clean: { done: number; total: number };
      candles: { done: number; total: number };
      eta: {
        clean: number | null;
        candles: number | null;
        total: number | null;
      };
    } | null;
  } | null;
  /** Per-kind fetch progress (cumulative done vs still-open) and observed-rate ETA; null if nothing planned. */
  crawlProgress: CrawlProgress | null;
  queue: { kind: JobKind; status: string; count: number }[];
  pending: number;
  rate: {
    requestsPerMinute: number;
    avgBytesPerResponse: number;
    etaHours: number | null;
    lastRequestAt: string | null;
    windowSize: number;
  };
  schedule: { raw: string; windows: string[]; marketHoursBlackout: string };
  disk: { dir: string; freeGb: number; minFreeGb: number };
  recentFailures: {
    key: string;
    kind: JobKind;
    httpStatus: number | null;
    lastError: string | null;
    attempts: number;
    finishedAt: string | null;
  }[];
};

/**
 * The worker keeps its counters in memory in another process, so the status endpoint measures the
 * same things from the crawl log tail plus the queue. Everything here is a read; the endpoint never
 * starts or stops a process.
 */
export async function crawlStatus(
  prisma: PrismaClient,
  now = new Date(),
  dirs: { logDir?: string; rawDir?: string } = {},
): Promise<CrawlStatus> {
  const config = env();
  const logDir = dirs.logDir ?? config.CRAWL_LOG_DIR;
  const rawDir = dirs.rawDir ?? config.RAW_DATA_DIR;
  const control = await readControl(prisma);
  const pending = await pendingJobCount(prisma, ALL_JOB_KINDS);
  const lines: JobLogLine[] = readRecentCrawlLog(logDir);
  const snap = snapshotFromLines(lines, pending, now.getTime());
  const progress = parsePostProgress(control?.postProgress);
  const counts = await jobCounts(prisma);
  // The calendar span of the planned crawl: identity jobs carry no date, the rest do.
  const dateSpan = await prisma.crawlJob.aggregate({
    _min: { date: true },
    _max: { date: true },
  });

  return {
    control: control
      ? {
          desiredState: control.desiredState,
          workerState: control.workerState,
          currentJobKey: control.currentJobKey,
          heartbeatAt: control.heartbeatAt
            ? control.heartbeatAt.toISOString()
            : null,
          workerAlive: isWorkerAlive(control.heartbeatAt, now),
          blocked: control.blocked,
          blockedReason: control.blockedReason,
          kinds: control.kinds,
          postProgress: progress
            ? {
                stage: progress.stage,
                startedAt: progress.startedAt,
                updatedAt: progress.updatedAt,
                clean: {
                  done: progress.clean.done,
                  total: progress.clean.total,
                },
                candles: {
                  done: progress.candles.done,
                  total: progress.candles.total,
                },
                eta: postEtaSec(progress),
              }
            : null,
        }
      : null,
    crawlProgress: buildCrawlProgress(counts, lines, {
      from: dateSpan._min.date,
      to: dateSpan._max.date,
    }),
    queue: counts,
    pending,
    rate: {
      requestsPerMinute: snap.requestsPerMinute,
      avgBytesPerResponse: snap.avgBytesPerResponse,
      etaHours: Number.isFinite(snap.etaHours) ? snap.etaHours : null,
      lastRequestAt: snap.lastRequestAt,
      windowSize: lines.length,
    },
    schedule: {
      raw: config.CRAWL_SCHEDULE,
      // An empty schedule means "always"; the page says that in Persian rather than showing "always".
      windows:
        config.CRAWL_SCHEDULE.trim() === ""
          ? []
          : formatSchedule(parseSchedule(config.CRAWL_SCHEDULE))
              .split(",")
              .map((part) => part.trim())
              .filter(Boolean),
      marketHoursBlackout: "09:00-12:30 Asia/Tehran",
    },
    disk: {
      dir: rawDir,
      freeGb: Math.round(freeDiskGb(rawDir) * 10) / 10,
      minFreeGb: config.MIN_FREE_DISK_GB,
    },
    recentFailures: (await recentFailures(prisma)).map((row) => ({
      key: row.key,
      kind: row.kind,
      httpStatus: row.httpStatus,
      lastError: row.lastError,
      attempts: row.attempts,
      finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    })),
  };
}

export type ControlPatch = {
  action: "start" | "pause" | "clear-block";
  confirm?: boolean;
};

export type ControlResult =
  | { status: "ok"; state: ControlState }
  | { status: "conflict"; message: string };

/**
 * Writes the shared control row only. `start` refuses while the breaker is tripped so a human
 * reads the reason before the queue is released (docs/00: stop and tell the human).
 */
export async function applyControlAction(
  prisma: PrismaClient,
  action: ControlPatch["action"],
): Promise<ControlResult> {
  const existing = await ensureControl(prisma);

  if (action === "clear-block") {
    if (existing.blocked) await clearBlocked(prisma);
    return { status: "ok", state: (await readControl(prisma)) as ControlState };
  }

  if (action === "start" && existing.blocked) {
    return {
      status: "conflict",
      message: `Blocked: ${existing.blockedReason ?? "unknown reason"}. Clear the block first.`,
    };
  }

  await setDesiredState(prisma, action === "start" ? "RUNNING" : "PAUSED");
  return { status: "ok", state: (await readControl(prisma)) as ControlState };
}
