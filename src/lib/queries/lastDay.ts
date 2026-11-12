import type { PrismaClient } from "@prisma/client";

/** One option contract as it traded on the newest crawled day. */
export type LastDayContract = {
  id: number;
  insCode: string;
  symbol: string;
  optionType: "CALL" | "PUT" | null;
  strike: number | null;
  expiry: string | null;
  underlying: string | null;
  priceFirst: number | null;
  priceLast: number | null;
  volume: number;
  trades: number;
};

export type LastDayUnderlying = {
  symbol: string;
  contracts: number;
  trades: number;
  volume: number;
};

/** The same totals for the traded day before the newest one, for the day-over-day line. */
export type DayTotals = {
  day: string;
  contracts: number;
  trades: number;
  volume: number;
};

export type LastDay = {
  /** newest day the daily history proves traded, `YYYY-MM-DD`; null on an empty database */
  day: string | null;
  latest: DayTotals | null;
  previous: DayTotals | null;
  totals: {
    underlyings: number;
    calls: number;
    puts: number;
    callTrades: number;
    putTrades: number;
    callVolume: number;
    putVolume: number;
    /** contracts whose expiry falls on that day */
    expiring: number;
  };
  /** how complete the day is: fetched, cleaned, still queued, and the cleaner's verdicts */
  crawl: {
    rawFiles: number;
    cleaned: number;
    pendingJobs: number;
    ticksParsed: number;
    ticksRejected: number;
    ok: number;
    mismatch: number;
    other: number;
    /** when the newest tick file landed, ISO timestamp; the day itself can lag behind this */
    lastFetchAt: string | null;
  };
  top: LastDayContract[];
  byUnderlying: LastDayUnderlying[];
};

const isoDay = (value: Date | null | undefined): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

/**
 * Everything the overview page shows for the newest crawled trading day, from the tables the crawl
 * already writes (`DailyBar`, `RawFile`, `QualityReport`, `CrawlJob`) so it cannot claim a day the
 * crawl did not fetch. Each query is bounded by the `DailyBar_date_idx` index on a single day, and
 * tick counts come from `QualityReport` rather than `Tick` (docs/08 forbids scanning `Tick`).
 */
export async function lastCrawlDay(
  prisma: PrismaClient,
  topLimit = 10,
): Promise<LastDay> {
  const days = await prisma.$queryRaw<
    { date: Date; contracts: bigint; trades: bigint; volume: bigint | null }[]
  >`
    SELECT date, count(*)::bigint AS contracts,
           coalesce(sum("tradeCount"), 0)::bigint AS trades,
           coalesce(sum(volume), 0)::bigint AS volume
    FROM "DailyBar" WHERE "tradeCount" > 0
    GROUP BY date ORDER BY date DESC LIMIT 2
  `;
  const [latest, previous] = days;
  if (!latest) {
    return {
      day: null,
      latest: null,
      previous: null,
      totals: {
        underlyings: 0,
        calls: 0,
        puts: 0,
        callTrades: 0,
        putTrades: 0,
        callVolume: 0,
        putVolume: 0,
        expiring: 0,
      },
      crawl: {
        rawFiles: 0,
        cleaned: 0,
        pendingJobs: 0,
        ticksParsed: 0,
        ticksRejected: 0,
        ok: 0,
        mismatch: 0,
        other: 0,
        lastFetchAt: null,
      },
      top: [],
      byUnderlying: [],
    };
  }

  const day = latest.date;
  const totals = await prisma.$queryRaw<
    {
      underlyings: bigint;
      calls: bigint;
      puts: bigint;
      call_trades: bigint;
      put_trades: bigint;
      call_volume: bigint;
      put_volume: bigint;
      expiring: bigint;
      raw_files: bigint;
      cleaned: bigint;
      pending_jobs: bigint;
      ticks_parsed: bigint;
      ticks_rejected: bigint;
      ok: bigint;
      mismatch: bigint;
      other: bigint;
      last_fetch: Date | null;
    }[]
  >`
    WITH bars AS (
      SELECT i."underlyingId", i."optionType", i."expiry", i."id" AS instrument_id,
             b."tradeCount", b.volume
      FROM "DailyBar" b
      JOIN "Instrument" i ON i."id" = b."instrumentId"
      WHERE b.date = ${day} AND b."tradeCount" > 0
    )
    SELECT (SELECT count(DISTINCT "underlyingId") FROM bars)::bigint AS underlyings,
           (SELECT count(*) FILTER (WHERE "optionType" = 'CALL') FROM bars)::bigint AS calls,
           (SELECT count(*) FILTER (WHERE "optionType" = 'PUT') FROM bars)::bigint AS puts,
           (SELECT coalesce(sum("tradeCount") FILTER (WHERE "optionType" = 'CALL'), 0)
              FROM bars)::bigint AS call_trades,
           (SELECT coalesce(sum("tradeCount") FILTER (WHERE "optionType" = 'PUT'), 0)
              FROM bars)::bigint AS put_trades,
           (SELECT coalesce(sum(volume) FILTER (WHERE "optionType" = 'CALL'), 0)
              FROM bars)::bigint AS call_volume,
           (SELECT coalesce(sum(volume) FILTER (WHERE "optionType" = 'PUT'), 0)
              FROM bars)::bigint AS put_volume,
           (SELECT count(*) FILTER (WHERE "expiry" = ${day}) FROM bars)::bigint AS expiring,
           (SELECT count(*) FROM "RawFile"
             WHERE kind = 'TICKS'::"JobKind" AND date = ${day})::bigint AS raw_files,
           (SELECT count(*) FROM "QualityReport"
             WHERE date = ${day} AND status NOT IN ('MISSING_RAW', 'NO_DAILY'))::bigint AS cleaned,
           (SELECT count(*) FROM "CrawlJob"
             WHERE kind = 'TICKS'::"JobKind" AND date = ${day}
               AND status IN ('PENDING', 'RUNNING'))::bigint AS pending_jobs,
           (SELECT coalesce(sum("ticksParsed"), 0) FROM "QualityReport"
             WHERE date = ${day})::bigint AS ticks_parsed,
           (SELECT coalesce(sum("ticksRejected"), 0) FROM "QualityReport"
             WHERE date = ${day})::bigint AS ticks_rejected,
           (SELECT count(*) FROM "QualityReport"
             WHERE date = ${day} AND status = 'OK')::bigint AS ok,
           (SELECT count(*) FROM "QualityReport"
             WHERE date = ${day} AND status = 'MISMATCH')::bigint AS mismatch,
           (SELECT count(*) FROM "QualityReport"
             WHERE date = ${day}
               AND status NOT IN ('OK', 'MISMATCH', 'MISSING_RAW', 'NO_DAILY'))::bigint AS other,
           (SELECT max("fetchedAt") FROM "RawFile"
             WHERE kind = 'TICKS'::"JobKind") AS last_fetch
  `;
  const total = totals[0];

  const top = await prisma.$queryRaw<
    {
      id: number;
      ins_code: string;
      symbol: string;
      option_type: string | null;
      strike: number | null;
      expiry: Date | null;
      underlying: string | null;
      price_first: number | null;
      price_last: number | null;
      volume: bigint | null;
      trades: bigint;
    }[]
  >`
    SELECT i."id", i."insCode" AS ins_code, i."symbol", i."optionType" AS option_type,
           i."strike", i."expiry", u."symbol" AS underlying,
           b."priceFirst" AS price_first, b."priceLast" AS price_last,
           b.volume, b."tradeCount"::bigint AS trades
    FROM "DailyBar" b
    JOIN "Instrument" i ON i."id" = b."instrumentId"
    LEFT JOIN "Underlying" u ON u."id" = i."underlyingId"
    WHERE b.date = ${day} AND b."tradeCount" > 0
    ORDER BY b."tradeCount" DESC, b.volume DESC NULLS LAST
    LIMIT ${topLimit}
  `;

  const byUnderlying = await prisma.$queryRaw<
    {
      symbol: string;
      contracts: bigint;
      trades: bigint;
      volume: bigint;
    }[]
  >`
    SELECT coalesce(u."symbol", '—') AS symbol, count(*)::bigint AS contracts,
           sum(b."tradeCount")::bigint AS trades, coalesce(sum(b.volume), 0)::bigint AS volume
    FROM "DailyBar" b
    JOIN "Instrument" i ON i."id" = b."instrumentId"
    LEFT JOIN "Underlying" u ON u."id" = i."underlyingId"
    WHERE b.date = ${day} AND b."tradeCount" > 0
    GROUP BY u."id", u."symbol"
    ORDER BY trades DESC
    LIMIT 8
  `;

  return {
    day: isoDay(day),
    latest: {
      day: isoDay(latest.date) ?? "",
      contracts: Number(latest.contracts),
      trades: Number(latest.trades),
      volume: Number(latest.volume),
    },
    previous: previous
      ? {
          day: isoDay(previous.date) ?? "",
          contracts: Number(previous.contracts),
          trades: Number(previous.trades),
          volume: Number(previous.volume),
        }
      : null,
    totals: {
      underlyings: Number(total?.underlyings ?? 0),
      calls: Number(total?.calls ?? 0),
      puts: Number(total?.puts ?? 0),
      callTrades: Number(total?.call_trades ?? 0),
      putTrades: Number(total?.put_trades ?? 0),
      callVolume: Number(total?.call_volume ?? 0),
      putVolume: Number(total?.put_volume ?? 0),
      expiring: Number(total?.expiring ?? 0),
    },
    crawl: {
      rawFiles: Number(total?.raw_files ?? 0),
      cleaned: Number(total?.cleaned ?? 0),
      pendingJobs: Number(total?.pending_jobs ?? 0),
      ticksParsed: Number(total?.ticks_parsed ?? 0),
      ticksRejected: Number(total?.ticks_rejected ?? 0),
      ok: Number(total?.ok ?? 0),
      mismatch: Number(total?.mismatch ?? 0),
      other: Number(total?.other ?? 0),
      lastFetchAt: total?.last_fetch ? total.last_fetch.toISOString() : null,
    },
    top: top.map((row) => ({
      id: row.id,
      insCode: row.ins_code,
      symbol: row.symbol,
      optionType:
        row.option_type === "CALL" || row.option_type === "PUT"
          ? row.option_type
          : null,
      strike: row.strike,
      expiry: isoDay(row.expiry),
      underlying: row.underlying,
      priceFirst: row.price_first,
      priceLast: row.price_last,
      volume: Number(row.volume ?? 0),
      trades: Number(row.trades),
    })),
    byUnderlying: byUnderlying.map((row) => ({
      symbol: row.symbol,
      contracts: Number(row.contracts),
      trades: Number(row.trades),
      volume: Number(row.volume),
    })),
  };
}
