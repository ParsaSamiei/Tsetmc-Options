import { Prisma, type PrismaClient } from "@prisma/client";

export type CoverageDay = {
  /** `YYYY-MM-DD`, the trading day as the daily history stores it */
  day: string;
  /** contracts that traded that day, i.e. tick files the day should have */
  expected: number;
  /** raw tick files stored for that day */
  raw: number;
  /** contract-days the cleaner read and wrote a `QualityReport` for */
  cleaned: number;
  /** tick jobs for that day still waiting or running */
  pending: number;
};

export type CoverageTotals = {
  tradedDays: number;
  crawledDays: number;
  rawFiles: number;
  contractDaysExpected: number;
  /** traded contract-days with no raw file: the amount of crawling still missing */
  contractDaysMissing: number;
  pendingJobs: number;
};

export type Coverage = {
  days: CoverageDay[];
  totals: CoverageTotals;
  /** the window `days` covers, so the page can say what it left out */
  window: { from: string | null; to: string | null; limit: number | null };
  /** oldest and newest day the daily bars prove traded, so the calendar can clamp its months */
  earliestDay: string | null;
  latestDay: string | null;
};

export type CoverageRequest = {
  /** newest traded days, used when no Gregorian range is given */
  limit?: number;
  from?: string;
  to?: string;
};

const isoDay = (value: Date | null | undefined): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

/**
 * Crawled versus not-crawled, straight from the tables the crawl and the cleaner already write:
 * `DailyBar` says what should exist, `RawFile` what was fetched, `QualityReport` what the cleaner
 * read and `CrawlJob` what is still queued. No new state, so it cannot drift from reality
 * (docs/03 rule 3).
 */
export async function crawlCoverage(
  prisma: PrismaClient,
  request: CoverageRequest = {},
): Promise<Coverage> {
  const limit = request.limit ?? 30;
  const bounds =
    request.from && request.to
      ? Prisma.sql`SELECT ${request.from}::date AS first_day, ${request.to}::date AS last_day`
      : Prisma.sql`SELECT min(date) AS first_day, NULL::date AS last_day
          FROM (SELECT date FROM traded ORDER BY date DESC LIMIT ${limit}) recent`;

  const rows = await prisma.$queryRaw<
    {
      date: Date;
      expected: number;
      raw: number;
      cleaned: number;
      pending: number;
    }[]
  >`
    WITH traded AS (
      SELECT date, count(*)::int AS expected
      FROM "DailyBar" WHERE "tradeCount" > 0 GROUP BY date
    ),
    bounds AS (${bounds}),
    stored AS (
      SELECT date, count(*)::int AS raw
      FROM "RawFile"
      WHERE kind = 'TICKS'::"JobKind" AND date IS NOT NULL
        AND date >= (SELECT first_day FROM bounds)
        AND date <= coalesce((SELECT last_day FROM bounds), 'infinity'::date)
      GROUP BY date
    ),
    cleaned AS (
      -- one report row per raw file the cleaner read, whatever its verdict: exactly "has been processed"
      SELECT date, count(*)::int AS cleaned
      FROM "QualityReport"
      WHERE status NOT IN ('MISSING_RAW', 'NO_DAILY')
        AND date >= (SELECT first_day FROM bounds)
        AND date <= coalesce((SELECT last_day FROM bounds), 'infinity'::date)
      GROUP BY date
    ),
    queued AS (
      SELECT date,
             count(*) FILTER (WHERE status IN ('PENDING', 'RUNNING'))::int AS pending
      FROM "CrawlJob"
      WHERE kind = 'TICKS'::"JobKind" AND date IS NOT NULL
        AND date >= (SELECT first_day FROM bounds)
        AND date <= coalesce((SELECT last_day FROM bounds), 'infinity'::date)
      GROUP BY date
    ),
    every_day AS (
      SELECT date FROM traded WHERE date >= (SELECT first_day FROM bounds)
        AND date <= coalesce((SELECT last_day FROM bounds), 'infinity'::date)
      UNION SELECT date FROM stored
      UNION SELECT date FROM cleaned
      UNION SELECT date FROM queued
    )
    SELECT d.date,
           coalesce(t.expected, 0)::int AS expected,
           coalesce(s.raw, 0)::int AS raw,
           coalesce(c.cleaned, 0)::int AS cleaned,
           coalesce(q.pending, 0)::int AS pending
    FROM every_day d
    LEFT JOIN traded t ON t.date = d.date
    LEFT JOIN stored s ON s.date = d.date
    LEFT JOIN cleaned c ON c.date = d.date
    LEFT JOIN queued q ON q.date = d.date
    ORDER BY d.date DESC
  `;

  const totals = await prisma.$queryRaw<
    {
      traded_days: bigint;
      crawled_days: bigint;
      raw_files: bigint;
      expected_days: bigint;
      missing_days: bigint;
      pending_jobs: bigint;
      traded_from: Date | null;
      traded_to: Date | null;
    }[]
  >`
    SELECT (SELECT count(DISTINCT date) FROM "DailyBar"
             WHERE "tradeCount" > 0) AS traded_days,
           (SELECT min(date) FROM "DailyBar"
             WHERE "tradeCount" > 0) AS traded_from,
           (SELECT max(date) FROM "DailyBar"
             WHERE "tradeCount" > 0) AS traded_to,
           (SELECT count(DISTINCT date) FROM "RawFile"
             WHERE kind = 'TICKS'::"JobKind") AS crawled_days,
           (SELECT count(*) FROM "RawFile"
             WHERE kind = 'TICKS'::"JobKind") AS raw_files,
           (SELECT count(*) FROM "DailyBar" WHERE "tradeCount" > 0) AS expected_days,
           (SELECT count(*) FROM "DailyBar" d
             WHERE d."tradeCount" > 0 AND NOT EXISTS (
               SELECT 1 FROM "RawFile" r
               JOIN "Instrument" i ON i."insCode" = r."insCode"
               WHERE r.kind = 'TICKS'::"JobKind" AND r.date = d.date AND i."id" = d."instrumentId"
             )) AS missing_days,
           (SELECT count(*) FROM "CrawlJob"
             WHERE kind = 'TICKS'::"JobKind" AND status IN ('PENDING', 'RUNNING')) AS pending_jobs
  `;
  const total = totals[0];
  const days = rows.map((row) => ({
    day: row.date.toISOString().slice(0, 10),
    expected: Number(row.expected),
    raw: Number(row.raw),
    cleaned: Number(row.cleaned),
    pending: Number(row.pending),
  }));

  return {
    days,
    totals: {
      tradedDays: Number(total?.traded_days ?? 0),
      crawledDays: Number(total?.crawled_days ?? 0),
      rawFiles: Number(total?.raw_files ?? 0),
      contractDaysExpected: Number(total?.expected_days ?? 0),
      contractDaysMissing: Number(total?.missing_days ?? 0),
      pendingJobs: Number(total?.pending_jobs ?? 0),
    },
    window: {
      from: days.length > 0 ? days[days.length - 1].day : null,
      to: days.length > 0 ? days[0].day : null,
      limit: request.from && request.to ? null : limit,
    },
    earliestDay: isoDay(total?.traded_from),
    latestDay: isoDay(total?.traded_to),
  };
}
