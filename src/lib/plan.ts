import type { RawDailyBar } from "./parse";
import { formatYyyymmdd, toYyyymmdd, yyyymmddToUtcDate } from "./dates";

export type PlannedTickJob = {
  insCode: string;
  yyyymmdd: string;
};

export function ticksJobKey(insCode: string, yyyymmdd: string): string {
  return `TICKS:${insCode}:${yyyymmdd}`;
}

export function dailyJobKey(insCode: string): string {
  return `DAILY_HISTORY:${insCode}`;
}

/** Days with at least one trade become tick jobs. Zero-trade daily rows are skipped. */
export function tickJobsFromBars(
  bars: RawDailyBar[],
  range?: { from?: string; to?: string },
): PlannedTickJob[] {
  const from = range?.from ? Number(toYyyymmdd(range.from)) : undefined;
  const to = range?.to ? Number(toYyyymmdd(range.to)) : undefined;
  return bars
    .filter((bar) => bar.tradeCount > 0)
    .filter((bar) => (from === undefined ? true : bar.dEven >= from))
    .filter((bar) => (to === undefined ? true : bar.dEven <= to))
    .map((bar) => ({
      insCode: bar.insCode,
      yyyymmdd: String(bar.dEven),
    }))
    .sort((a, b) =>
      a.insCode === b.insCode
        ? a.yyyymmdd.localeCompare(b.yyyymmdd)
        : a.insCode.localeCompare(b.insCode),
    );
}

/** 6 req/s → 21,600/hour (REQUEST_DELAY_MS=167). Laptop estimate: ~12 running hours/day. */
export function crawlEta(jobCount: number, reqPerSec = 6, hoursPerDay = 12) {
  const seconds = jobCount / reqPerSec;
  const hours = seconds / 3600;
  return {
    jobCount,
    reqPerSec,
    hours: Math.round(hours * 10) / 10,
    daysAtHoursPerDay: Math.round((hours / hoursPerDay) * 10) / 10,
    hoursPerDay,
  };
}

export function barDate(bar: RawDailyBar): Date {
  return yyyymmddToUtcDate(String(bar.dEven));
}

export function formatBarDay(bar: RawDailyBar): string {
  return formatYyyymmdd(barDate(bar));
}
