import { describe, expect, it } from "vitest";
import { fixtureRegistryReport } from "./fixtureReport";

describe("fixtureRegistryReport", () => {
  it("summarises the 2026-10-17 discover + watch fixtures", () => {
    const report = fixtureRegistryReport();
    expect(report.candidates).toBeGreaterThan(500);
    expect(report.watchCount).toBe(18);
    expect(report.hintCount).toBeGreaterThanOrEqual(18);
    expect(report.unionCount).toBe(26);
    expect(report.unmatchedHints).toEqual([]);
    expect(report.zharomDaily.plannedTickJobs).toBe(50);
  });
});
