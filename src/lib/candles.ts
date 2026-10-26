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
