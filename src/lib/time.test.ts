import { describe, expect, it } from "vitest";
import {
  formatDuration,
  jalaliMonth,
  jalaliToIso,
  parseHEven,
  tehranLocalToUtc,
  toJalali,
} from "./time";

describe("tehranLocalToUtc", () => {
  it("converts the course example 2023-05-24 09:00:05 to 05:30:05Z", () => {
    const utc = tehranLocalToUtc(2023, 5, 24, 90005);
    expect(utc.toISOString()).toBe("2023-05-24T05:30:05.000Z");
  });

  it("left-pads hours before 10:00", () => {
    expect(parseHEven(90005)).toEqual({ hour: 9, minute: 0, second: 5 });
    const utc = tehranLocalToUtc(2023, 5, 24, 5);
    expect(utc.toISOString()).toBe("2023-05-23T20:30:05.000Z");
  });

  it("keeps midnight local as previous UTC evening", () => {
    const utc = tehranLocalToUtc(2023, 5, 24, 0);
    expect(utc.toISOString()).toBe("2023-05-23T20:30:00.000Z");
  });

  it("converts end of a typical session 12:30:00", () => {
    const utc = tehranLocalToUtc(2023, 5, 24, 123000);
    expect(utc.toISOString()).toBe("2023-05-24T09:00:00.000Z");
  });
});

describe("jalali calendar", () => {
  it("reads a Gregorian day as its Jalali day", () => {
    expect(toJalali(new Date("2026-10-28T00:00:00Z"))).toEqual({
      year: 1405,
      month: 8,
      day: 6,
    });
  });

  it("lists a 31-day month as Gregorian dates, Saturday first", () => {
    const month = jalaliMonth(1405, 1);
    expect(month.days).toBe(31);
    expect(month.dates[0]).toBe("2026-03-21");
    expect(month.dates.at(-1)).toBe("2026-04-20");
    expect(month.firstWeekday).toBe(0); // 1405/01/01 was a Saturday
  });

  it("lists a 30-day month and a leap Esfand", () => {
    const aban = jalaliMonth(1405, 8);
    expect(aban.days).toBe(30);
    expect(aban.dates[0]).toBe("2026-10-23");
    expect(aban.dates.at(-1)).toBe("2026-11-21");
    expect(aban.firstWeekday).toBe(6); // a Friday

    const esfand = jalaliMonth(1403, 12);
    expect(esfand.days).toBe(30); // 1403 is a leap year
    expect(esfand.dates.at(-1)).toBe("2025-03-20");
  });

  it("turns a picked Jalali day back into the ISO date a URL carries", () => {
    expect(jalaliToIso(1405, 8, 6)).toBe("2026-10-28");
    expect(jalaliToIso(1405, 1, 1)).toBe("2026-03-21");
    expect(jalaliToIso(1403, 12, 30)).toBe("2025-03-20");
    expect(jalaliToIso(1401, 5, 31)).toBe("2022-08-22");
  });

  it("rejects a month or day the calendar does not have", () => {
    expect(jalaliToIso(1405, 13, 1)).toBeNull();
    expect(jalaliToIso(1405, 8, 31)).toBeNull();
    expect(jalaliToIso(1405, 8, 0)).toBeNull();
  });
});

describe("formatDuration", () => {
  it("shows seconds alone below a minute", () => {
    expect(formatDuration(0)).toBe("۰ ثانیه");
    expect(formatDuration(45)).toBe("۴۵ ثانیه");
  });

  it("shows minutes and seconds below an hour", () => {
    expect(formatDuration(125)).toBe("۲ دقیقه و ۵ ثانیه");
    expect(formatDuration(60)).toBe("۱ دقیقه");
  });

  it("drops the seconds part once it reaches an hour", () => {
    expect(formatDuration(3600)).toBe("۱ ساعت");
    expect(formatDuration(5400)).toBe("۱ ساعت و ۳۰ دقیقه");
    expect(formatDuration(3605)).toBe("۱ ساعت");
  });

  it("clamps negatives and rounds fractional seconds", () => {
    expect(formatDuration(-10)).toBe("۰ ثانیه");
    expect(formatDuration(45.6)).toBe("۴۶ ثانیه");
  });
});
