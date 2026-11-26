import type { JobKind } from "@prisma/client";
import type { JobLogLine } from "@/lib/crawlLog";

/**
 * Per-kind progress of the fetch phase, derived entirely from reads the status endpoint already
 * does: the queue's per-kind/status counts (how much of each kind is done vs still to do) and the
 * crawl-log tail (the observed request rate of each kind). No worker cooperation and no extra
 * column are needed, so the panel is live as soon as the web app reads it.
 *
 * `done`/`total` are cumulative over every job of that kind ever planned (DONE+SKIPPED vs those
 * plus PENDING+RUNNING); permanently FAILED jobs are excluded here and reported in the failures
 * table instead. The ETA uses the observed wall-clock rate of the recent log window — sleep,
 * backoff and market-hours idle all show up in it — not the configured ceiling, matching the
 * overall rate ETA. A kind with work left but no completed request in the window reads as
 * "unknown" rather than a guessed number.
 */
export type CrawlKindProgress = {
  kind: JobKind;
  /** DONE + SKIPPED, all time */
  done: number;
  /** PENDING + RUNNING right now */
  remaining: number;
  /** done + remaining */
  total: number;
  /** observed completions per minute in the log window */
  ratePerMinute: number;
  /** seconds to finish this kind; null unmeasured, 0 complete */
  etaSec: number | null;
};

export type CrawlProgress = {
  /** minutes spanned by the log window the rates come from */
  windowMinutes: number;
  kinds: CrawlKindProgress[];
  /** sum of the per-kind ETAs, only when every kind with work left has a measured rate */
  etaSec: number | null;
  /** oldest job date in the queue as YYYY-MM-DD; null when no job carries a date */
  dateFrom: string | null;
  /** newest job date in the queue as YYYY-MM-DD; null when no job carries a date */
  dateTo: string | null;
};

/** The date span of the planned crawl: min/max of the jobs' dates (identity jobs have none). */
export type CrawlDateSpan = { from: Date | null; to: Date | null };

/** A `@db.Date` column reads back as UTC midnight; the calendar day is the ISO prefix. */
export function isoDay(date: Date | null): string | null {
  if (!date) return null;
  const time = date.getTime();
  if (!Number.isFinite(time)) return null;
  return date.toISOString().slice(0, 10);
}

const KIND_ORDER: JobKind[] = [
  "DISCOVER_DAY",
  "INSTRUMENT_INFO",
  "DAILY_HISTORY",
  "TICKS",
];

export type KindStatusCount = { kind: JobKind; status: string; count: number };

const DONE_STATUSES = new Set(["DONE", "SKIPPED"]);
const OPEN_STATUSES = new Set(["PENDING", "RUNNING"]);

export function kindCounts(
  counts: KindStatusCount[],
  kind: JobKind,
): { done: number; remaining: number } {
  let done = 0;
  let remaining = 0;
  for (const row of counts) {
    if (row.kind !== kind) continue;
    if (DONE_STATUSES.has(row.status)) done += row.count;
    else if (OPEN_STATUSES.has(row.status)) remaining += row.count;
  }
  return { done, remaining };
}

/** Minutes between the first and last log line; 0 when there is nothing to measure. */
export function logWindowMinutes(lines: JobLogLine[]): number {
  if (lines.length < 2) return 0;
  const first = new Date(lines[0].at).getTime();
  const last = new Date(lines[lines.length - 1].at).getTime();
  if (!Number.isFinite(first) || !Number.isFinite(last) || last <= first)
    return 0;
  return (last - first) / 60_000;
}

export function kindRatePerMinute(
  lines: JobLogLine[],
  kind: JobKind,
  windowMinutes: number,
): number {
  if (windowMinutes <= 0) return 0;
  let done = 0;
  for (const line of lines) {
    if (line.kind === kind && DONE_STATUSES.has(line.outcome)) done += 1;
  }
  return done / windowMinutes;
}

export function kindEtaSec(
  remaining: number,
  ratePerMinute: number,
): number | null {
  if (remaining <= 0) return 0;
  if (ratePerMinute <= 0) return null;
  return Math.round((remaining / ratePerMinute) * 60);
}

export function buildCrawlProgress(
  counts: KindStatusCount[],
  lines: JobLogLine[],
  dateSpan: CrawlDateSpan = { from: null, to: null },
): CrawlProgress | null {
  const windowMinutes = logWindowMinutes(lines);
  const kinds: CrawlKindProgress[] = KIND_ORDER.map((kind) => {
    const { done, remaining } = kindCounts(counts, kind);
    const rate = kindRatePerMinute(lines, kind, windowMinutes);
    return {
      kind,
      done,
      remaining,
      total: done + remaining,
      ratePerMinute: Math.round(rate * 10) / 10,
      etaSec: kindEtaSec(remaining, rate),
    };
  });
  // Nothing ever planned for any kind: there is no crawl to show progress for.
  if (kinds.every((row) => row.total === 0)) return null;
  const etaSec = kinds.every(
    (row) => row.remaining === 0 || row.etaSec !== null,
  )
    ? kinds.reduce((sum, row) => sum + (row.etaSec ?? 0), 0)
    : null;
  return {
    windowMinutes: Math.round(windowMinutes * 10) / 10,
    kinds,
    etaSec,
    dateFrom: isoDay(dateSpan.from),
    dateTo: isoDay(dateSpan.to),
  };
}
