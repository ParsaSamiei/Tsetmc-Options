import type { PrismaClient } from "@prisma/client";
import type { Pool } from "pg";
import { TIMEFRAMES } from "@/lib/candles";
import {
  formatYyyymmdd,
  toYyyymmdd,
  yyyymmddToIso,
  yyyymmddToUtcDate,
} from "@/lib/dates";
import { cleanTicks, countTickFiles, type CleanSummary } from "./clean";
import { buildCandles, dayBounds, type CandleSummary } from "./candles";
import type { PipelineReport } from "./progress";

const DAY_MS = 24 * 60 * 60 * 1000;

export type PostProcessResult = {
  from: string;
  to: string;
  clean: CleanSummary;
  candles: CandleSummary[];
};

/**
 * The offline half of the pipeline for one day range: raw gzip -> Tick + QualityReport -> Candle.
 * No network, and both steps delete and re-write the range, so running it twice is harmless (docs/06).
 * Dates are `YYYYMMDD` or `YYYY-MM-DD`; the candles step needs the ISO form.
 */
export async function postProcessRange(opts: {
  prisma: PrismaClient;
  pool: Pool;
  rawRoot: string;
  from: string;
  to: string;
  report?: PipelineReport;
}): Promise<PostProcessResult> {
  const report = opts.report;
  report?.stage("clean");
  const clean = await cleanTicks({
    prisma: opts.prisma,
    pool: opts.pool,
    rawRoot: opts.rawRoot,
    from: opts.from,
    to: opts.to,
    dryRun: false,
    onFile: report ? () => report.cleanFile() : undefined,
  });
  const bounds = dayBounds(isoDay(opts.from), isoDay(opts.to));
  report?.stage("candles");
  const candles = [];
  for (const timeframe of TIMEFRAMES) {
    candles.push(
      await buildCandles(opts.prisma, { timeframe, dryRun: false, ...bounds }),
    );
    report?.candleStep();
  }
  return { from: opts.from, to: opts.to, clean, candles };
}

/** `dayBounds` only speaks ISO, while the crawl keys and `RawFile` dates are `YYYYMMDD`. */
function isoDay(value: string): string {
  return yyyymmddToIso(toYyyymmdd(value));
}

/**
 * Days with a successful raw tick file that has no QualityReport row yet. A worker stopped between
 * its last fetch and the queue draining leaves exactly this behind, and a later drain pass never
 * looks at those days: it is scoped to the files that pass fetched itself.
 *
 * Raw files whose instrument is unknown are left out — `cleanTicks` skips them, so counting them
 * would make the day look dirty forever.
 */
export async function findUncleanedTickDays(
  prisma: PrismaClient,
): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ day: Date }[]>`
    SELECT DISTINCT r."date" AS day
    FROM "RawFile" r
    JOIN "Instrument" i ON i."insCode" = r."insCode"
    LEFT JOIN "QualityReport" q
      ON q."instrumentId" = i."id" AND q."date" = r."date"
    WHERE r."kind" = 'TICKS'
      AND r."httpStatus" = 200
      AND r."date" IS NOT NULL
      AND q."instrumentId" IS NULL
    ORDER BY 1
  `;
  return rows.map((row) => formatYyyymmdd(row.day));
}

/**
 * Clean and build candles for the given days. Cleaning rewrites a whole range, so the days are cut
 * into contiguous runs: repairing two stray days must not re-read every file in between.
 */
export async function postProcessDays(
  opts: { prisma: PrismaClient; pool: Pool; rawRoot: string },
  days: string[],
  report?: PipelineReport,
): Promise<PostProcessResult[]> {
  const runs = contiguousRuns(days);
  if (report) {
    // Name the whole pass up front so the ETA has a real denominator from the first flush: every
    // clean file across the runs, and one candle step per timeframe per run.
    const perRun = await Promise.all(
      runs.map((run) => countTickFiles(opts.prisma, run)),
    );
    const cleanFiles = perRun.reduce((sum, n) => sum + n, 0);
    report.setTotals(cleanFiles, runs.length * TIMEFRAMES.length);
  }
  const results: PostProcessResult[] = [];
  for (const run of runs) {
    results.push(
      await postProcessRange({ ...opts, from: run.from, to: run.to, report }),
    );
  }
  return results;
}

function contiguousRuns(days: string[]): { from: string; to: string }[] {
  const runs: { from: string; to: string }[] = [];
  for (const day of [...new Set(days)].sort()) {
    const last = runs[runs.length - 1];
    if (last && day === dayAfter(last.to)) last.to = day;
    else runs.push({ from: day, to: day });
  }
  return runs;
}

function dayAfter(day: string): string {
  return formatYyyymmdd(new Date(yyyymmddToUtcDate(day).getTime() + DAY_MS));
}
