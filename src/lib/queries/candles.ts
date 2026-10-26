import type { PrismaClient } from "@prisma/client";
import type { CandleRow, TimeframeName } from "../candles";

/**
 * Candles are precomputed by `crawler candles`; the API only reads them. `volume` is a BigInt
 * column (summed tick volume can pass the int range) and is narrowed to a number here because a
 * single contract-day of option volume never approaches 2^53.
 */
export async function listCandles(
  prisma: PrismaClient,
  opts: {
    instrumentId: number;
    timeframe: TimeframeName;
    from?: Date;
    to?: Date;
    limit: number;
  },
): Promise<CandleRow[]> {
  const rows = await prisma.$queryRaw<
    {
      bucketStart: Date;
      open: number;
      high: number;
      low: number;
      close: number;
      volume: bigint;
      trades: number;
    }[]
  >`
    SELECT "bucketStart", open, high, low, close, volume, trades
    FROM "Candle"
    WHERE "instrumentId" = ${opts.instrumentId}
      AND "timeframe" = ${opts.timeframe}::"Timeframe"
      AND (${opts.from ?? null}::timestamptz IS NULL
           OR "bucketStart" >= ${opts.from ?? null}::timestamptz)
      AND (${opts.to ?? null}::timestamptz IS NULL
           OR "bucketStart" < ${opts.to ?? null}::timestamptz)
    ORDER BY "bucketStart"
    LIMIT ${opts.limit}
  `;
  return rows.map((row) => ({
    bucketStart: row.bucketStart,
    open: row.open,
    high: row.high,
    low: row.low,
    close: row.close,
    volume: Number(row.volume),
    trades: row.trades,
  }));
}
