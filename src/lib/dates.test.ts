import { describe, expect, it } from "vitest";
import { eachYyyymmdd, isTseSessionDay } from "./dates";

describe("isTseSessionDay", () => {
  it("treats Saturday as open and Thursday/Friday as closed", () => {
    expect(isTseSessionDay("2026-10-17")).toBe(true);
    expect(isTseSessionDay("20261016")).toBe(false);
    expect(isTseSessionDay("2026-10-15")).toBe(false);
  });
});

describe("eachYyyymmdd", () => {
  it("skips the weekend pair around 2026-10-17", () => {
    expect(eachYyyymmdd("2026-10-15", "2026-10-18")).toEqual([
      "20261017",
      "20261018",
    ]);
  });
});
