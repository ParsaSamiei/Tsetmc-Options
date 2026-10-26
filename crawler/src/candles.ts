import { Prisma, type PrismaClient } from "@prisma/client";
import { timeframeInterval, type TimeframeName } from "@/lib/candles";
import { yyyymmddToUtcDate } from "@/lib/dates";

export type CandleSummary = {
  timeframe: TimeframeName;
  dryRun: boolean;
  instruments: number;
  buckets: number;
  rowsWritten: number;
};

type CandleRange = { from?: Date; to?: Date; insCode?: string };

/**
 * `+03:30` origin makes `date_bin` step out from Tehran midnight, so an hourly bucket starts at
 * 10:00 Tehran (06:30 UTC) rather than at a UTC boundary. Iran has no DST for these dates.
 */
const TEHRAN_ORIGIN = "TIMESTAMPTZ '2000-01-01 00:00:00+03:30'";

function tickFilter(range: CandleRange): Prisma.Sql {
  return Prisma.sql`
    (${range.from ?? null}::timestamptz IS NULL OR t.ts >= ${range.from ?? null}::timestamptz)
    AND (${range.to ?? null}::timestamptz IS NULL OR t.ts < ${range.to ?? null}::timestamptz)
    AND (${range.insCode ?? null}::text IS NULL OR t."instrumentId" IN (
      SELECT "id" FROM "Instrument" WHERE "insCode" = ${range.insCode ?? null}::text))
  `;
}

function bucketFilter(
  timeframe: TimeframeName,
  range: CandleRange,
): Prisma.Sql {
  return Prisma.sql`
    "timeframe" = ${timeframe}::"Timeframe"
    AND (${range.from ?? null}::timestamptz IS NULL
         OR "bucketStart" >= ${range.from ?? null}::timestamptz)
    AND (${range.to ?? null}::timestamptz IS NULL
         OR "bucketStart" < ${range.to ?? null}::timestamptz)
    AND (${range.insCode ?? null}::text IS NULL
         OR "instrumentId" IN (
           SELECT "id" FROM "Instrument" WHERE "insCode" = ${range.insCode ?? null}::text))
  `;
}

function binnedCte(range: CandleRange, interval: string): Prisma.Sql {
  return Prisma.sql`
    WITH binned AS (
      SELECT t."instrumentId",
             date_bin(${interval}::interval, t.ts, ${Prisma.raw(TEHRAN_ORIGIN)}) AS bucket,
             t.ts, t.seq, t.price, t.volume
      FROM "Tick" t
      WHERE ${tickFilter(range)}
    )
  `;
}

/**
 * Candles are derived data, rebuilt from `Tick` and stored only for buckets that actually traded
 * (illiquid options are sparse; empty candles would be invented, docs/06). The range is deleted
 * first so a rerun after re-cleaning cannot leave stale rows.
 */
export async function buildCandles(
  prisma: PrismaClient,
  opts: { timeframe: TimeframeName; dryRun: boolean } & CandleRange,
): Promise<CandleSummary> {
  const interval = timeframeInterval(opts.timeframe);

  if (opts.dryRun) {
    const rows = await prisma.$queryRaw<
      { buckets: bigint; instruments: bigint }[]
    >`
      ${binnedCte(opts, interval)}
      SELECT count(*)::bigint AS buckets,
             count(DISTINCT "instrumentId")::bigint AS instruments
      FROM (SELECT DISTINCT "instrumentId", bucket FROM binned) sized
    `;
    return {
      timeframe: opts.timeframe,
      dryRun: true,
      instruments: Number(rows[0]?.instruments ?? 0),
      buckets: Number(rows[0]?.buckets ?? 0),
      rowsWritten: 0,
    };
  }

  await prisma.$transaction([
    prisma.$executeRaw`
      DELETE FROM "Candle"
      WHERE ${bucketFilter(opts.timeframe, opts)}
    `,
    prisma.$executeRaw`${binnedCte(opts, interval)},
      opening AS (
        SELECT DISTINCT ON ("instrumentId", bucket)
               "instrumentId", bucket, price AS open
        FROM binned
        ORDER BY "instrumentId", bucket, ts, seq
      ),
      closing AS (
        SELECT DISTINCT ON ("instrumentId", bucket)
               "instrumentId", bucket, price AS close
        FROM binned
        ORDER BY "instrumentId", bucket, ts DESC, seq DESC
      ),
      grouped AS (
        SELECT "instrumentId", bucket,
               max(price) AS high, min(price) AS low,
               sum(volume)::bigint AS volume, count(*)::int AS trades
        FROM binned
        GROUP BY "instrumentId", bucket
      )
      INSERT INTO "Candle"
        ("instrumentId", "timeframe", "bucketStart", open, high, low, close, volume, trades)
      SELECT g."instrumentId", ${opts.timeframe}::"Timeframe", g.bucket,
             o.open, g.high, g.low, c.close, g.volume, g.trades
      FROM grouped g
      JOIN opening o ON o."instrumentId" = g."instrumentId" AND o.bucket = g.bucket
      JOIN closing c ON c."instrumentId" = g."instrumentId" AND c.bucket = g.bucket
    `,
  ]);

  const rows = await prisma.$queryRaw<
    { buckets: bigint; instruments: bigint }[]
  >`
    SELECT count(*)::bigint AS buckets, count(DISTINCT "instrumentId")::bigint AS instruments
    FROM "Candle"
    WHERE ${bucketFilter(opts.timeframe, opts)}
  `;
  return {
    timeframe: opts.timeframe,
    dryRun: false,
    instruments: Number(rows[0]?.instruments ?? 0),
    buckets: Number(rows[0]?.buckets ?? 0),
    rowsWritten: Number(rows[0]?.buckets ?? 0),
  };
}

/** CLI dates are `YYYY-MM-DD`; the end is exclusive so a whole day is [00:00, 24:00) UTC. */
export function dayBounds(
  from?: string,
  to?: string,
): { from?: Date; to?: Date } {
  return {
    from: from ? yyyymmddToUtcDate(from) : undefined,
    to: to
      ? new Date(yyyymmddToUtcDate(to).getTime() + 24 * 60 * 60 * 1000)
      : undefined,
  };
}
