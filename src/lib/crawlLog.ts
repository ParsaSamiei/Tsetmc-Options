import {
  appendFileSync,
  closeSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  statSync,
} from "node:fs";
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
 * ETA uses the observed rate, not the configured ceiling: sleep, market-hours and backoff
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
  // pending / rate gives minutes; the report wants hours and days
  const etaMinutes =
    requestsPerMinute > 0 ? pending / requestsPerMinute : Number.NaN;
  const etaHours = etaMinutes / 60;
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

const TAIL_BYTES = 64 * 1024;

/**
 * The web app cannot see the worker's in-memory metrics, so `/api/crawl/status` measures the
 * same things from the log tail: the last requests, their rate and their size.
 */
export function readRecentCrawlLog(logDir: string, limit = 200): JobLogLine[] {
  const file = path.join(logDir, "crawl.jsonl");
  let text = "";
  let truncated = false;
  try {
    const stats = statSync(file);
    const start = Math.max(0, stats.size - TAIL_BYTES);
    truncated = start > 0;
    const fd = openSync(file, "r");
    try {
      const buffer = Buffer.alloc(stats.size - start);
      readSync(fd, buffer, 0, buffer.length, start);
      text = buffer.toString("utf8");
    } finally {
      closeSync(fd);
    }
  } catch {
    return [];
  }
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  // a tail read starts in the middle of a line, and the worker appends while we read
  if (truncated) lines.shift();
  const parsed: JobLogLine[] = [];
  for (const line of lines.slice(-limit)) {
    try {
      const value = JSON.parse(line) as JobLogLine;
      if (typeof value.at === "string" && typeof value.outcome === "string") {
        parsed.push(value);
      }
    } catch {
      // ignore a torn line rather than fail the status endpoint
    }
  }
  return parsed;
}

/** Rate and ETA from the observed log window, using the same definition as the CLI. */
export function snapshotFromLines(
  lines: JobLogLine[],
  pending: number,
  nowMs = Date.now(),
): Snapshot & { lastRequestAt: string | null } {
  const last = lines.length > 0 ? lines[lines.length - 1] : null;
  const firstMs = lines.length > 0 ? new Date(lines[0].at).getTime() : nowMs;
  const metrics = createMetrics(Number.isFinite(firstMs) ? firstMs : nowMs);
  for (const line of lines) recordOutcome(metrics, line.outcome, line.bytes);
  return {
    ...snapshot(metrics, pending, nowMs),
    lastRequestAt: last ? last.at : null,
  };
}
