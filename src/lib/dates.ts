/** Gregorian YYYY-MM-DD → YYYYMMDD */
export function isoToYyyymmdd(iso: string): string {
  return iso.replaceAll("-", "");
}

export function yyyymmddToIso(value: string): string {
  if (!/^\d{8}$/.test(value)) {
    throw new Error(`bad yyyymmdd: ${value}`);
  }
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

export function toYyyymmdd(value: string): string {
  if (/^\d{8}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return isoToYyyymmdd(value);
  throw new Error(`bad date: ${value}`);
}

export function yyyymmddToUtcDate(value: string): Date {
  const ymd = toYyyymmdd(value);
  return new Date(
    Date.UTC(
      Number(ymd.slice(0, 4)),
      Number(ymd.slice(4, 6)) - 1,
      Number(ymd.slice(6, 8)),
    ),
  );
}

export function formatYyyymmdd(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

/**
 * TSE cash/options sessions run Saturday–Wednesday (closed Thursday and Friday).
 * Verified against fixtures: 2026-10-17 (Saturday) had trades; 2026-10-16 (Friday) did not.
 */
export function isTseSessionDay(value: string): boolean {
  const weekday = yyyymmddToUtcDate(value).getUTCDay();
  return weekday !== 4 && weekday !== 5;
}

export function eachYyyymmdd(
  from: string,
  to: string,
  sessionDaysOnly = true,
): string[] {
  const days: string[] = [];
  const start = yyyymmddToUtcDate(from);
  const end = yyyymmddToUtcDate(to);
  for (
    let cursor = start.getTime();
    cursor <= end.getTime();
    cursor += 24 * 60 * 60 * 1000
  ) {
    const stamp = formatYyyymmdd(new Date(cursor));
    if (!sessionDaysOnly || isTseSessionDay(stamp)) days.push(stamp);
  }
  return days;
}
