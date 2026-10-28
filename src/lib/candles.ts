import { TEHRAN_OFFSET_MS } from "./time";

export const TIMEFRAMES = ["M1", "M5", "M15", "H1"] as const;
export type TimeframeName = (typeof TIMEFRAMES)[number];

const SQL_BY_TIMEFRAME: Record<
  TimeframeName,
  { interval: string; ms: number }
> = {
  M1: { interval: "1 minute", ms: 60_000 },
  M5: { interval: "5 minutes", ms: 5 * 60_000 },
  M15: { interval: "15 minutes", ms: 15 * 60_000 },
  H1: { interval: "1 hour", ms: 60 * 60_000 },
};

export function isTimeframe(value: string): value is TimeframeName {
  return (TIMEFRAMES as readonly string[]).includes(value);
}

export function timeframeInterval(tf: TimeframeName): string {
  return SQL_BY_TIMEFRAME[tf].interval;
}

export function timeframeMillis(tf: TimeframeName): number {
  return SQL_BY_TIMEFRAME[tf].ms;
}

/**
 * Buckets must start on Tehran wall-clock boundaries (an H1 candle opens at 10:00 Tehran, not
 * 10:00 UTC), so the check is against local milliseconds since local midnight.
 */
export function bucketIsTehranAligned(
  bucketStart: Date,
  tf: TimeframeName,
): boolean {
  const local = bucketStart.getTime() + TEHRAN_OFFSET_MS;
  const sinceMidnight = ((local % 86_400_000) + 86_400_000) % 86_400_000;
  return sinceMidnight % timeframeMillis(tf) === 0;
}

export type CandleRow = {
  bucketStart: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
};

/** One row of the exchange's daily history, as `/api/instruments/[id]/daily` serves it. */
export type DailyBar = {
  date: string;
  priceFirst: number | null;
  priceLast: number | null;
  priceClose: number | null;
  priceHigh: number | null;
  priceLow: number | null;
  volume: number | null;
  tradeCount: number | null;
};

export type DailyCandle = {
  bucketStart: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
};

/**
 * The chart's day view draws `DailyBar` rows directly: no tick rebucketing, so a day candle is
 * exactly what the exchange reported, and the whole history fits in one response (one row per
 * trading day). `DailyBar` has a row for every trading day, and untraded rows carry zero prices
 * that would flatten the scale, so only days with trades become candles.
 */
export function dailyCandles(rows: DailyBar[], through: string): DailyCandle[] {
  const candles: DailyCandle[] = [];
  const traded = rows.filter(
    (row) => row.date.slice(0, 10) <= through && (row.tradeCount ?? 0) > 0,
  );
  for (const row of traded) {
    const close = row.priceClose ?? row.priceLast;
    if (close === null) continue;
    const open = row.priceFirst ?? close;
    candles.push({
      bucketStart: `${row.date.slice(0, 10)}T00:00:00.000Z`,
      open,
      high: row.priceHigh ?? Math.max(open, close),
      low: row.priceLow ?? Math.min(open, close),
      close,
      volume: Number(row.volume ?? 0),
      trades: row.tradeCount ?? 0,
    });
  }
  return candles;
}

/** lightweight-charts expects `{ time, open, high, low, close }` with volume kept separate. */
export function toChartCandles(rows: CandleRow[]): {
  candles: {
    time: string;
    open: number;
    high: number;
    low: number;
    close: number;
  }[];
  volumes: { time: string; volume: number }[];
} {
  return {
    candles: rows.map((row) => ({
      time: row.bucketStart.toISOString(),
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
    })),
    volumes: rows.map((row) => ({
      time: row.bucketStart.toISOString(),
      volume: row.volume,
    })),
  };
}
