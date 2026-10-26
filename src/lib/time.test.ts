import { describe, expect, it } from "vitest";
import { parseHEven, tehranLocalToUtc } from "./time";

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
