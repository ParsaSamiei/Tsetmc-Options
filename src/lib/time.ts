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

export function formatPrice(rials: number): string {
  return `${formatNumber(rials)} ریال`;
}
