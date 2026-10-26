import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";

const MAX_LOG_BYTES = 5 * 1024 * 1024;

export type JobLogLine = {
  at: string;
  key: string;
  kind: string;
  outcome: "DONE" | "SKIPPED" | "RETRY" | "FAILED";
  httpStatus: number;
  bytes: number;
  durationMs: number;
  attempt: number;
  error?: string;
};

function rotate(file: string): void {
  let size = 0;
  try {
    size = statSync(file).size;
  } catch {
    return;
  }
  if (size > MAX_LOG_BYTES) renameSync(file, `${file}.1`);
}

/** One JSON line per request, kept for the measurements in the course report. */
export function appendCrawlLog(logDir: string, line: JobLogLine): void {
  mkdirSync(logDir, { recursive: true });
  const file = path.join(logDir, "crawl.jsonl");
  rotate(file);
  appendFileSync(file, `${JSON.stringify(line)}\n`);
}

export type Metrics = {
  startedAtMs: number;
  completed: number;
  failed: number;
  bytes: number;
};

export function createMetrics(nowMs = Date.now()): Metrics {
  return { startedAtMs: nowMs, completed: 0, failed: 0, bytes: 0 };
}

export function recordOutcome(
  metrics: Metrics,
  outcome: JobLogLine["outcome"],
  bytes: number,
): void {
  if (outcome === "DONE" || outcome === "SKIPPED") metrics.completed += 1;
  else metrics.failed += 1;
  metrics.bytes += Math.max(0, bytes);
}

export type Snapshot = {
  elapsedMinutes: number;
  requestsPerMinute: number;
  avgBytesPerResponse: number;
  pending: number;
  etaHours: number;
  etaDays: number;
};

/**
 * ETA uses the observed rate, not the 2 req/s ceiling: sleep, market-hours and backoff
 * all make the real rate lower than the theoretical one.
 */
export function snapshot(
  metrics: Metrics,
  pending: number,
  nowMs = Date.now(),
): Snapshot {
  const elapsedMinutes = Math.max(
    (nowMs - metrics.startedAtMs) / 60_000,
    1 / 60,
  );
  const requestsPerMinute = metrics.completed / elapsedMinutes;
  const etaHours =
    requestsPerMinute > 0 ? pending / requestsPerMinute : Number.NaN;
  return {
    elapsedMinutes: Math.round(elapsedMinutes * 10) / 10,
    requestsPerMinute: Math.round(requestsPerMinute * 10) / 10,
    avgBytesPerResponse:
      metrics.completed === 0
        ? 0
        : Math.round(metrics.bytes / metrics.completed),
    pending,
    etaHours: Number.isFinite(etaHours)
      ? Math.round(etaHours * 10) / 10
      : Number.NaN,
    etaDays: Number.isFinite(etaHours)
      ? Math.round((etaHours / 24) * 10) / 10
      : Number.NaN,
  };
}

export function formatProgress(line: JobLogLine, snap: Snapshot): string {
  const eta = Number.isFinite(snap.etaHours) ? `${snap.etaHours}h` : "unknown";
  return [
    `${line.key} ${line.outcome} http=${line.httpStatus} bytes=${line.bytes}`,
    `pending=${snap.pending} rate=${snap.requestsPerMinute}/min eta=${eta}`,
  ].join("  ");
}
