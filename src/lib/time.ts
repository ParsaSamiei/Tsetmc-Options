export const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60 * 1000;

/** Wall clock in Asia/Tehran using the fixed +03:30 offset (no DST). */
export function tehranWallClock(now = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
} {
  const shifted = new Date(now.getTime() + TEHRAN_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday: shifted.getUTCDay(),
  };
}

function padHEven(hEven: number): string {
  return String(hEven).padStart(6, "0");
}

export function parseHEven(hEven: number): {
  hour: number;
  minute: number;
  second: number;
} {
  const padded = padHEven(hEven);
  const hour = Number(padded.slice(0, 2));
  const minute = Number(padded.slice(2, 4));
  const second = Number(padded.slice(4, 6));
  return { hour, minute, second };
}

export function isValidHEven(hEven: number): boolean {
  if (!Number.isInteger(hEven) || hEven < 0) return false;
  const { hour, minute, second } = parseHEven(hEven);
  return hour <= 23 && minute <= 59 && second <= 59;
}

/**
 * TSETMC times are Tehran local (UTC+3:30, no DST for this project's dates).
 * Example: 2023-05-24 09:00:05 Tehran → 2023-05-24 05:30:05Z.
 */
export function tehranLocalToUtc(
  year: number,
  month: number,
  day: number,
  hEven: number,
): Date {
  const { hour, minute, second } = parseHEven(hEven);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  return new Date(utcGuess - TEHRAN_OFFSET_MS);
}

export function formatJalali(date: Date): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatTehranTime(date: Date): string {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("fa-IR").format(value);
}

const jalaliParts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

/** Latin digits on purpose: this feeds arithmetic, not copy (`formatJalali` feeds copy). */
export function toJalali(date: Date): {
  year: number;
  month: number;
  day: number;
} {
  const parts = jalaliParts.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

export type JalaliMonth = {
  year: number;
  month: number;
  days: number;
  /** 0 = Saturday, the first column of a Persian calendar */
  firstWeekday: number;
  /** Gregorian `YYYY-MM-DD` of every day, day 1 first */
  dates: string[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const monthCache = new Map<string, JalaliMonth>();

/**
 * A Jalali month as Gregorian dates, found by walking the calendar `Intl` already implements — the
 * project keeps no date library (docs/08). The scan starts on 1 March of the Gregorian year the
 * Jalali year begins in, so it is short and cached.
 */
export function jalaliMonth(year: number, month: number): JalaliMonth {
  const key = `${year}-${month}`;
  const cached = monthCache.get(key);
  if (cached) return cached;

  let cursor = Date.UTC(year + 621, 2, 1);
  let current = toJalali(new Date(cursor));
  for (let step = 0; step < 370; step += 1) {
    if (current.year === year && current.month === month) break;
    cursor += DAY_MS;
    current = toJalali(new Date(cursor));
  }

  const dates: string[] = [];
  while (current.year === year && current.month === month) {
    dates.push(new Date(cursor).toISOString().slice(0, 10));
    cursor += DAY_MS;
    current = toJalali(new Date(cursor));
  }

  const result: JalaliMonth = {
    year,
    month,
    days: dates.length,
    firstWeekday: (new Date(`${dates[0]}T00:00:00Z`).getUTCDay() + 1) % 7,
    dates,
  };
  monthCache.set(key, result);
  return result;
}

const yearFormatter = new Intl.NumberFormat("fa-IR", { useGrouping: false });

/**
 * The Gregorian `YYYY-MM-DD` of a Jalali date. Reads it from the cached month scan so the picker
 * and the coverage calendar agree on month lengths and leap years without a second algorithm.
 */
export function jalaliToIso(
  year: number,
  month: number,
  day: number,
): string | null {
  if (month < 1 || month > 12 || day < 1) return null;
  return jalaliMonth(year, month).dates[day - 1] ?? null;
}

/** Years are identifiers, not quantities: ۱۴۰۵, never ۱٬۴۰۵. */
export function formatYear(year: number): string {
  return yearFormatter.format(year);
}

export function formatPrice(rials: number): string {
  return `${formatNumber(rials)} ریال`;
}

/**
 * A coarse Persian duration for estimates: hours and minutes once it reaches an hour, minutes and
 * seconds below that, seconds alone below a minute. Sub-second precision is noise for a pace-based
 * ETA, and the seconds part is dropped at the hour scale so the line stays short.
 */
export function formatDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${formatNumber(hours)} ساعت`);
  if (minutes > 0) parts.push(`${formatNumber(minutes)} دقیقه`);
  if (hours === 0 && seconds > 0) parts.push(`${formatNumber(seconds)} ثانیه`);
  if (parts.length === 0) return `${formatNumber(0)} ثانیه`;
  return parts.join(" و ");
}
