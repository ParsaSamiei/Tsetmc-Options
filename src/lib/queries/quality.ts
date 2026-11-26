import { Prisma, type PrismaClient } from "@prisma/client";
import { jalaliYearOf, jalaliYmdToIso } from "@/lib/jalali";
import { decodeQualityNotes, sumRejected } from "@/lib/qualityNotes";
import { type RejectReason } from "@/lib/clean";

/** Gregorian `YYYY-MM-DD` trading-date bounds, inclusive from and exclusive to. */
export type QualityScope = { from?: string; to?: string };

/**
 * One SQL fragment for every table the quality run reads. `alias` is a literal chosen here, never
 * user input; the dates are bound parameters. A scope of `{}` is `TRUE`, so the default run stays
 * exactly the all-history answer the web page has always shown.
 */
function scopeFilter(alias: string, scope: QualityScope): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (scope.from)
    conditions.push(
      Prisma.sql`${Prisma.raw(alias)}."date" >= ${scope.from}::date`,
    );
  if (scope.to)
    conditions.push(
      Prisma.sql`${Prisma.raw(alias)}."date" < ${scope.to}::date`,
    );
  return conditions.length > 0
    ? Prisma.join(conditions, " AND ")
    : Prisma.sql`TRUE`;
}

export type GapRow = {
  symbol: string;
  insCode: string;
  date: string;
  status: string;
  ticksParsed: number;
  ticksRejected: number;
  dailyTradeCount: number | null;
  matchRatio: number | null;
  notes: string;
};

export type YearCoverage = {
  /** Jalali year in which the trades happened, not the expiry year */
  jalaliYear: number;
  /** contract-days the daily file says traded that year: the honest denominator */
  tradedContractDays: number;
  /** traded contract-days holding a raw tick file the site answered with 200 */
  crawledContractDays: number;
};

export type QualityMetrics = {
  generatedAt: string;
  /** the trading-date window this answer covers; empty means all history */
  scope: QualityScope;
  statusDays: Record<string, number>;
  reportRows: number;
  tradingDays: number;
  tradingDaysWithRaw: number;
  dayCoverageRatio: number | null;
  daysWithTicks: number;
  ticksTotal: number;
  tickInstruments: number;
  comparedDays: number;
  daysAtOrAbove98: number;
  excellentRatio: number | null;
  rejectedRate: number | null;
  rejectedByReason: Record<RejectReason, number>;
  underlyingTotal: number;
  underlyingsRepresented: number;
  coverageByJalaliYear: YearCoverage[];
  checks: {
    allUnderlyingsRepresented: boolean;
    dayCoverageAtLeast98: boolean;
    excellentAtLeast98: boolean;
    expiredContractsCovered: boolean;
  };
  gaps: GapRow[];
  gapTotal: number;
};

/** Days the daily file says were traded; `withRaw` is the honest numerator for coverage.
 * A 502 HTML error page stored as the raw is not a tick file, so only httpStatus=200 counts —
 * the same rule the cleaner's MISSING_RAW report uses. */
async function dayCoverage(
  prisma: PrismaClient,
  scope: QualityScope,
): Promise<{ tradingDays: number; tradingDaysWithRaw: number }> {
  const rows = await prisma.$queryRaw<
    { trading_days: bigint; with_raw: bigint }[]
  >`
    SELECT count(*)::bigint AS trading_days,
           count(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM "RawFile" r
             WHERE r."kind" = 'TICKS' AND r."insCode" = i."insCode" AND r."date" = d."date"
               AND r."httpStatus" = 200
           ))::bigint AS with_raw
    FROM "DailyBar" d
    JOIN "Instrument" i ON i."id" = d."instrumentId"
    WHERE d."tradeCount" > 0 AND ${scopeFilter("d", scope)}
  `;
  return {
    tradingDays: Number(rows[0]?.trading_days ?? 0),
    tradingDaysWithRaw: Number(rows[0]?.with_raw ?? 0),
  };
}

/**
 * Tick totals from `QualityReport`, not from `Tick`: counting 80M+ tick rows took ~20 s per page
 * load. The cleaner writes each day's ticks and its `ticksParsed` count in one transaction
 * (crawler/src/clean.ts), so the sums are exactly the stored row counts — verified against
 * `count(*)` on the whole table. See docs/06 "Tick counts come from the quality report".
 */
async function tickTotals(
  prisma: PrismaClient,
  scope: QualityScope,
): Promise<{ total: number; instruments: number }> {
  const rows = await prisma.$queryRaw<{ total: bigint; instruments: bigint }[]>`
    SELECT coalesce(sum(q."ticksParsed"), 0)::bigint AS total,
           count(DISTINCT q."instrumentId") FILTER (WHERE q."ticksParsed" > 0)::bigint AS instruments
    FROM "QualityReport" q
    WHERE ${scopeFilter("q", scope)}
  `;
  return {
    total: Number(rows[0]?.total ?? 0),
    instruments: Number(rows[0]?.instruments ?? 0),
  };
}

async function rejectedByReason(
  prisma: PrismaClient,
  scope: QualityScope,
): Promise<Record<RejectReason, number>> {
  const rows = await prisma.$queryRaw<{ notes: string | null }[]>`
    SELECT q.notes FROM "QualityReport" q
    WHERE q."ticksRejected" > 0 AND ${scopeFilter("q", scope)}
  `;
  return sumRejected(rows.map((row) => decodeQualityNotes(row.notes)));
}

/**
 * Coverage by the Jalali year the trades happened in, counted in contract-days.
 *
 * The denominator comes from `DailyBar` — the site's own record that the contract traded that day —
 * so it is frozen for past years instead of being "all contracts we happen to have discovered".
 * A contract that exists but never traded is not a gap, and a year is not 100% just because one
 * 10-day window touched every contract. Jalali grouping happens here because Postgres has no
 * Persian calendar; the query returns one row per trading day.
 */
async function jalaliCoverage(
  prisma: PrismaClient,
  scope: QualityScope,
): Promise<YearCoverage[]> {
  const rows = await prisma.$queryRaw<
    { date: Date; traded: number; crawled: number }[]
  >`
    SELECT d."date",
           count(*)::int AS traded,
           count(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM "RawFile" r
             JOIN "Instrument" i ON i."insCode" = r."insCode"
             WHERE r."kind" = 'TICKS' AND r."date" = d."date"
               AND i."id" = d."instrumentId" AND r."httpStatus" = 200
           ))::int AS crawled
    FROM "DailyBar" d
    WHERE d."tradeCount" > 0 AND ${scopeFilter("d", scope)}
    GROUP BY d."date"
    ORDER BY d."date"
  `;
  const byYear = new Map<number, YearCoverage>();
  for (const row of rows) {
    const year = jalaliYearOf(row.date);
    const entry = byYear.get(year) ?? {
      jalaliYear: year,
      tradedContractDays: 0,
      crawledContractDays: 0,
    };
    entry.tradedContractDays += Number(row.traded);
    entry.crawledContractDays += Number(row.crawled);
    byYear.set(year, entry);
  }
  return [...byYear.values()].sort((a, b) => b.jalaliYear - a.jalaliYear);
}

/**
 * The course target: every contract expiring in 1403 or earlier has at least one tick.
 * The expiry cut-off stays fixed; the *evidence* is read in the run's date scope, so a 1403+ run
 * cannot quietly borrow a 1402 tick to call a 1402-expiry contract covered.
 */
async function expiredContractsCovered(
  prisma: PrismaClient,
  scope: QualityScope,
): Promise<boolean> {
  const first1404 = jalaliYmdToIso(1404, 1, 1);
  // "Has a tick" reads the quality report for the same reason as `tickTotals`: one indexed
  // probe per contract into a 246k-row table instead of into 80M+ tick rows.
  const rows = await prisma.$queryRaw<{ total: bigint; covered: bigint }[]>`
    SELECT count(*)::bigint AS total,
           count(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM "QualityReport" q
             WHERE q."instrumentId" = i."id" AND q."ticksParsed" > 0
               AND ${scopeFilter("q", scope)}
           ))::bigint AS covered
    FROM "Instrument" i
    WHERE i."expiry" IS NOT NULL AND i."expiry" < ${first1404}::date
  `;
  const total = Number(rows[0]?.total ?? 0);
  return total > 0 && Number(rows[0]?.covered ?? 0) === total;
}

async function gapRows(
  prisma: PrismaClient,
  limit: number,
  scope: QualityScope,
): Promise<GapRow[]> {
  const rows = await prisma.$queryRaw<
    {
      symbol: string;
      ins_code: string;
      date: Date;
      status: string;
      ticks_parsed: number;
      ticks_rejected: number;
      daily_trade_count: number | null;
      match_ratio: number | null;
      notes: string | null;
    }[]
  >`
    SELECT i."symbol", i."insCode", q."date", q.status::text AS status,
           q."ticksParsed" AS ticks_parsed, q."ticksRejected" AS ticks_rejected,
           q."dailyTradeCount" AS daily_trade_count, q."matchRatio" AS match_ratio,
           q."notes"
    FROM "QualityReport" q
    JOIN "Instrument" i ON i."id" = q."instrumentId"
    WHERE q.status <> 'OK' AND ${scopeFilter("q", scope)}
    ORDER BY q."date" DESC, q."dailyTradeCount" DESC NULLS LAST, q."instrumentId"
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    symbol: row.symbol,
    insCode: row.ins_code,
    date: row.date.toISOString().slice(0, 10),
    status: row.status,
    ticksParsed: row.ticks_parsed,
    ticksRejected: row.ticks_rejected,
    dailyTradeCount: row.daily_trade_count,
    matchRatio: row.match_ratio,
    notes: decodeQualityNotes(row.notes).notes.join("; "),
  }));
}

/**
 * Everything the `/quality` page and the `quality` CLI show, computed from the database only.
 * Ratios are `null` when there is nothing to divide by, never reported as 100%.
 *
 * Results are cached in memory for a minute: the numbers only change when the cleaner runs,
 * and the home page, the quality page and the API all ask for the same summary. `generatedAt`
 * keeps the computation time, so a cached answer never claims to be fresher than it is.
 */
const QUALITY_CACHE_TTL_MS = 60_000;
const qualityCache = new Map<
  string,
  { computedAt: number; metrics: QualityMetrics }
>();

export async function collectQuality(
  prisma: PrismaClient,
  opts: { gapLimit?: number } & QualityScope = {},
): Promise<QualityMetrics> {
  const gapLimit = opts.gapLimit ?? 2000;
  const scope: QualityScope = { from: opts.from, to: opts.to };
  // The cache key carries the scope: an all-history page request must never hand a date-scoped
  // CLI export its answer (or the other way round).
  const key = `${gapLimit}|${scope.from ?? ""}|${scope.to ?? ""}`;
  const cached = qualityCache.get(key);
  if (cached && Date.now() - cached.computedAt < QUALITY_CACHE_TTL_MS) {
    return cached.metrics;
  }
  const metrics = await computeQuality(prisma, gapLimit, scope);
  qualityCache.set(key, { computedAt: Date.now(), metrics });
  return metrics;
}

async function computeQuality(
  prisma: PrismaClient,
  gapLimit: number,
  scope: QualityScope,
): Promise<QualityMetrics> {
  const statusRows = await prisma.$queryRaw<{ status: string; days: bigint }[]>`
    SELECT q.status::text AS status, count(*)::bigint AS days
    FROM "QualityReport" q
    WHERE ${scopeFilter("q", scope)}
    GROUP BY q.status
  `;
  const statusDays: Record<string, number> = {};
  let reportRows = 0;
  for (const row of statusRows) {
    statusDays[row.status] = Number(row.days);
    reportRows += Number(row.days);
  }

  const aggregate = await prisma.$queryRaw<
    {
      parsed: bigint;
      rejected: bigint;
      compared: bigint;
      passed: bigint;
      days_with_ticks: bigint;
    }[]
  >`
    SELECT coalesce(sum(q."ticksParsed"), 0)::bigint AS parsed,
           coalesce(sum(q."ticksRejected"), 0)::bigint AS rejected,
           count(*) FILTER (WHERE q."matchRatio" IS NOT NULL)::bigint AS compared,
           count(*) FILTER (WHERE q."matchRatio" >= 0.98)::bigint AS passed,
           count(*) FILTER (WHERE q."ticksParsed" > 0)::bigint AS days_with_ticks
    FROM "QualityReport" q
    WHERE ${scopeFilter("q", scope)}
  `;
  const totals = aggregate[0] ?? {
    parsed: 0n,
    rejected: 0n,
    compared: 0n,
    passed: 0n,
    days_with_ticks: 0n,
  };
  const parsed = Number(totals.parsed);
  const rejected = Number(totals.rejected);
  const compared = Number(totals.compared);
  const passed = Number(totals.passed);

  const days = await dayCoverage(prisma, scope);
  const ticks = await tickTotals(prisma, scope);
  const underlyings = await prisma.$queryRaw<
    { total: bigint; represented: bigint }[]
  >`
    SELECT (SELECT count(*) FROM "Underlying")::bigint AS total,
           (SELECT count(DISTINCT i."underlyingId")
              FROM "QualityReport" q
              JOIN "Instrument" i ON i."id" = q."instrumentId"
             WHERE q.status = 'OK' AND i."underlyingId" IS NOT NULL
                AND ${scopeFilter("q", scope)})::bigint AS represented
  `;
  const byReason = await rejectedByReason(prisma, scope);
  const coverageByJalaliYear = await jalaliCoverage(prisma, scope);
  const expiredCovered = await expiredContractsCovered(prisma, scope);
  const gaps = await gapRows(prisma, gapLimit, scope);
  const gapTotalRows = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*)::bigint AS count FROM "QualityReport" q
    WHERE q.status <> 'OK' AND ${scopeFilter("q", scope)}
  `;

  const underlyingTotal = Number(underlyings[0]?.total ?? 0);
  const underlyingsRepresented = Number(underlyings[0]?.represented ?? 0);
  const dayCoverageRatio =
    days.tradingDays === 0 ? null : days.tradingDaysWithRaw / days.tradingDays;
  const excellentRatio = compared === 0 ? null : passed / compared;

  return {
    generatedAt: new Date().toISOString(),
    scope,
    statusDays,
    reportRows,
    tradingDays: days.tradingDays,
    tradingDaysWithRaw: days.tradingDaysWithRaw,
    dayCoverageRatio,
    daysWithTicks: Number(totals.days_with_ticks),
    ticksTotal: ticks.total,
    tickInstruments: ticks.instruments,
    comparedDays: compared,
    daysAtOrAbove98: passed,
    excellentRatio,
    rejectedRate:
      parsed + rejected === 0 ? null : rejected / (parsed + rejected),
    rejectedByReason: byReason,
    underlyingTotal,
    underlyingsRepresented,
    coverageByJalaliYear,
    checks: {
      allUnderlyingsRepresented:
        underlyingTotal > 0 && underlyingsRepresented === underlyingTotal,
      dayCoverageAtLeast98: (dayCoverageRatio ?? 0) >= 0.98,
      excellentAtLeast98: (excellentRatio ?? 0) >= 0.98,
      expiredContractsCovered: expiredCovered,
    },
    gaps,
    gapTotal: Number(gapTotalRows[0]?.count ?? 0),
  };
}

function pct(value: number | null): string {
  return value === null ? "n/a (no data yet)" : `${(value * 100).toFixed(2)}%`;
}

function csvRow(values: (string | number | null)[]): string {
  return values
    .map((value) => {
      const text = value === null ? "" : String(value);
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    })
    .join(",");
}

export function qualityMarkdown(metrics: QualityMetrics): string {
  const lines: string[] = [];
  lines.push("# Data quality summary");
  lines.push("");
  lines.push(`Generated ${metrics.generatedAt} from the crawl database.`);
  lines.push(
    `Date scope: ${metrics.scope.from ?? "earliest"} (inclusive) → ${metrics.scope.to ?? "latest"} (exclusive), Gregorian trading dates.`,
  );
  lines.push("");
  lines.push("## Headline metrics");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("| ------ | ----- |");
  lines.push(
    `| Ticks stored | ${metrics.ticksTotal} across ${metrics.tickInstruments} contracts |`,
  );
  lines.push(
    `| Trading days with a raw tick file | ${metrics.tradingDaysWithRaw} / ${metrics.tradingDays} (${pct(metrics.dayCoverageRatio)}) |`,
  );
  lines.push(
    `| Days at or above 0.98 match ratio | ${metrics.daysAtOrAbove98} / ${metrics.comparedDays} (${pct(metrics.excellentRatio)}) |`,
  );
  lines.push(`| Days with at least one tick | ${metrics.daysWithTicks} |`);
  lines.push(
    `| Rejected tick rate | ${pct(metrics.rejectedRate)} (${
      Object.entries(metrics.rejectedByReason)
        .filter(([, count]) => count > 0)
        .map(([reason, count]) => `${reason}=${count}`)
        .join(", ") || "no rejections"
    }) |`,
  );
  lines.push(
    `| Underlyings with OK days | ${metrics.underlyingsRepresented} / ${metrics.underlyingTotal} |`,
  );
  lines.push("");
  lines.push("## Status breakdown");
  lines.push("");
  lines.push("| Status | Contract-days |");
  lines.push("| ------ | ------------- |");
  for (const [status, days] of Object.entries(metrics.statusDays)) {
    lines.push(`| ${status} | ${days} |`);
  }
  lines.push(
    `| (no report row) | ${metrics.tradingDays - metrics.reportRows} |`,
  );
  lines.push("");
  lines.push("## Crawl coverage by year (trade year)");
  lines.push("");
  lines.push(
    "| Year | Traded contract-days | With a usable tick file | Coverage |",
  );
  lines.push(
    "| ---- | -------------------- | ----------------------- | -------- |",
  );
  for (const row of metrics.coverageByJalaliYear) {
    const ratio =
      row.tradedContractDays === 0
        ? null
        : row.crawledContractDays / row.tradedContractDays;
    lines.push(
      `| ${row.jalaliYear} | ${row.tradedContractDays} | ${row.crawledContractDays} | ${pct(ratio)} |`,
    );
  }
  lines.push("");
  lines.push("## Course-level checks");
  lines.push("");
  lines.push(
    `- Pass (every underlying represented): ${metrics.checks.allUnderlyingsRepresented ? "met" : "not met"}`,
  );
  lines.push(
    `- Target (>=98% of trading days have raw ticks): ${metrics.checks.dayCoverageAtLeast98 ? "met" : "not met"}`,
  );
  lines.push(
    `- Excellent (>=98% of compared days match): ${metrics.checks.excellentAtLeast98 ? "met" : "not met"}`,
  );
  lines.push(
    `- Expired 1402-1403 contracts covered (tick evidence within the date scope): ${metrics.checks.expiredContractsCovered ? "met" : "not met"}`,
  );
  lines.push("");
  lines.push("## Known gaps");
  lines.push("");
  if (metrics.reportRows === 0) {
    lines.push(
      "Nothing has been cleaned yet, so there are no quality rows to judge. Run `npm run crawler -- clean` after a crawl.",
    );
  } else if (metrics.gapTotal === 0) {
    lines.push(
      "No contract-day is flagged; nothing is missing in the current dataset.",
    );
  } else {
    lines.push(
      `${metrics.gapTotal} contract-days are flagged non-OK. The 20 largest by daily trade count:`,
    );
    lines.push("");
    lines.push(
      "| Contract | Date | Status | Ticks | Daily count | Ratio | Note |",
    );
    lines.push(
      "| -------- | ---- | ------ | ----- | ----------- | ----- | ---- |",
    );
    for (const gap of metrics.gaps.slice(0, 20)) {
      lines.push(
        `| ${gap.symbol} | ${gap.date} | ${gap.status} | ${gap.ticksParsed} | ${gap.dailyTradeCount ?? "-"} | ${
          gap.matchRatio === null ? "-" : gap.matchRatio.toFixed(4)
        } | ${gap.notes.replace(/\|/g, "/") || "-"} |`,
      );
    }
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

export function qualityGapCsv(metrics: QualityMetrics): string {
  const header = csvRow([
    "symbol",
    "insCode",
    "date",
    "status",
    "ticksParsed",
    "ticksRejected",
    "dailyTradeCount",
    "matchRatio",
    "notes",
  ]);
  return `${[
    header,
    ...metrics.gaps.map((gap) =>
      csvRow([
        gap.symbol,
        gap.insCode,
        gap.date,
        gap.status,
        gap.ticksParsed,
        gap.ticksRejected,
        gap.dailyTradeCount,
        gap.matchRatio,
        gap.notes,
      ]),
    ),
  ].join("\n")}\n`;
}
