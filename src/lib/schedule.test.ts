import { describe, expect, it } from "vitest";
import {
  formatSchedule,
  isWithinSchedule,
  parseSchedule,
} from "@/lib/schedule";

const at = (hour: number, minute: number) =>
  new Date(2026, 9, 26, hour, minute, 0, 0);

describe("parseSchedule", () => {
  it("treats an empty schedule as always allowed", () => {
    expect(parseSchedule(undefined)).toEqual([]);
    expect(parseSchedule("  ")).toEqual([]);
    expect(isWithinSchedule(parseSchedule(""), at(3, 0))).toBe(true);
  });

  it("parses hh:mm-hh:mm windows", () => {
    expect(parseSchedule("22:00-07:00,13:00-18:00")).toEqual([
      { startMinutes: 22 * 60, endMinutes: 7 * 60 },
      { startMinutes: 13 * 60, endMinutes: 18 * 60 },
    ]);
  });

  it("rejects malformed entries instead of silently ignoring them", () => {
    expect(() => parseSchedule("22:00-7am")).toThrow(
      /bad CRAWL_SCHEDULE entry/,
    );
    expect(() => parseSchedule("25:00-26:00")).toThrow(
      /bad CRAWL_SCHEDULE entry/,
    );
  });
});

describe("isWithinSchedule", () => {
  const windows = parseSchedule("22:00-07:00,13:00-18:00");

  it("honours a window that crosses midnight", () => {
    expect(isWithinSchedule(windows, at(23, 30))).toBe(true);
    expect(isWithinSchedule(windows, at(2, 0))).toBe(true);
    expect(isWithinSchedule(windows, at(6, 59))).toBe(true);
    expect(isWithinSchedule(windows, at(7, 0))).toBe(false);
  });

  it("covers the afternoon window and the gap between windows", () => {
    expect(isWithinSchedule(windows, at(13, 0))).toBe(true);
    expect(isWithinSchedule(windows, at(17, 59))).toBe(true);
    expect(isWithinSchedule(windows, at(18, 0))).toBe(false);
    expect(isWithinSchedule(windows, at(19, 30))).toBe(false);
  });

  it("round-trips through formatSchedule", () => {
    expect(formatSchedule(windows)).toBe("22:00-07:00,13:00-18:00");
    expect(formatSchedule([])).toBe("always");
  });
});
