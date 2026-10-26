/**
 * Jalali → Gregorian. Needed because option names store expiry in Jalali while
 * option-watch `endDate` is Gregorian. Algorithm from the common jalaali calendar
 * conversion (no extra dependency).
 */
export function jalaliToGregorian(
  jy: number,
  jm: number,
  jd: number,
): { year: number; month: number; day: number } {
  const gy0 = jy <= 979 ? 621 : 1600;
  const jy0 = jy <= 979 ? jy : jy - 979;
  let days =
    365 * jy0 +
    Math.floor(jy0 / 33) * 8 +
    Math.floor(((jy0 % 33) + 3) / 4) +
    78 +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = gy0 + 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days += 1;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  gy += Math.floor((days - 1) / 365);
  if (days > 365) days = (days - 1) % 365;
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const monthLens = [
    0,
    31,
    leap ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  for (gm = 1; gm <= 12; gm += 1) {
    const len = monthLens[gm];
    if (gd <= len) break;
    gd -= len;
  }
  return { year: gy, month: gm, day: gd };
}

export function jalaliYmdToIso(jy: number, jm: number, jd: number): string {
  const g = jalaliToGregorian(jy, jm, jd);
  const mm = String(g.month).padStart(2, "0");
  const dd = String(g.day).padStart(2, "0");
  return `${g.year}-${mm}-${dd}`;
}

const persianYearFormatter = new Intl.DateTimeFormat("en-u-ca-persian", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
});

/** Persian (Jalali) calendar year of a Gregorian instant, e.g. 2026-10-17 → 1405. */
export function jalaliYearOf(date: Date): number {
  const part = persianYearFormatter
    .formatToParts(date)
    .find((entry) => entry.type === "year");
  const year = Number(part?.value ?? "");
  if (!Number.isInteger(year)) {
    throw new Error(`could not derive Jalali year for ${date.toISOString()}`);
  }
  return year;
}
