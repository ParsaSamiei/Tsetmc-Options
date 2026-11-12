import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseClosingPriceDailyList } from "./parse";
import { crawlEta, tickJobsFromBars, ticksJobKey } from "./plan";

const fixtures = path.join(process.cwd(), "fixtures/raw");

describe("tickJobsFromBars", () => {
  it("plans 50 tick jobs for ضهرم and skips zero-trade days", () => {
    const bars = parseClosingPriceDailyList(
      readFileSync(
        path.join(fixtures, "daily-list-option-zharom-0.json"),
        "utf8",
      ),
    );
    expect(bars).toHaveLength(59);
    const jobs = tickJobsFromBars(bars);
    expect(jobs).toHaveLength(50);
    expect(jobs.every((job) => job.insCode === "637801642303120")).toBe(true);
    expect(jobs.some((job) => job.yyyymmdd === "20261013")).toBe(false);
    expect(jobs.some((job) => job.yyyymmdd === "20261017")).toBe(true);
    expect(ticksJobKey("637801642303120", "20261017")).toBe(
      "TICKS:637801642303120:20261017",
    );
  });

  it("honours --from/--to", () => {
    const bars = parseClosingPriceDailyList(
      readFileSync(
        path.join(fixtures, "daily-list-option-zharom-0.json"),
        "utf8",
      ),
    );
    const jobs = tickJobsFromBars(bars, {
      from: "2026-10-01",
      to: "2026-10-17",
    });
    expect(jobs.every((job) => job.yyyymmdd >= "20261001")).toBe(true);
    expect(jobs.every((job) => job.yyyymmdd <= "20261017")).toBe(true);
    expect(jobs.length).toBeGreaterThan(0);
    expect(jobs.length).toBeLessThan(50);
  });
});

describe("crawlEta", () => {
  it("uses 6 req/s and 12-hour laptop days", () => {
    const eta = crawlEta(21600);
    expect(eta.hours).toBe(1);
    expect(eta.daysAtHoursPerDay).toBe(0.1);
  });
});
