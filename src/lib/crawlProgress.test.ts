import { describe, expect, it } from "vitest";
import type { JobLogLine } from "@/lib/crawlLog";
import {
  buildCrawlProgress,
  isoDay,
  kindCounts,
  kindEtaSec,
  kindRatePerMinute,
  logWindowMinutes,
  type KindStatusCount,
} from "./crawlProgress";

function line(
  kind: JobLogLine["kind"],
  outcome: JobLogLine["outcome"],
  at: string,
): JobLogLine {
  return {
    at,
    key: `${kind}:x`,
    kind,
    outcome,
    httpStatus: 200,
    bytes: 100,
    durationMs: 500,
    attempt: 1,
  };
}

const T0 = "2026-10-17T05:00:00.000Z";
const T10 = "2026-10-17T05:10:00.000Z";

describe("kindCounts", () => {
  it("adds DONE and SKIPPED as done, PENDING and RUNNING as remaining, ignores FAILED", () => {
    const counts: KindStatusCount[] = [
      { kind: "TICKS", status: "DONE", count: 100 },
      { kind: "TICKS", status: "SKIPPED", count: 5 },
      { kind: "TICKS", status: "PENDING", count: 20 },
      { kind: "TICKS", status: "RUNNING", count: 1 },
      { kind: "TICKS", status: "FAILED", count: 3 },
      { kind: "DAILY_HISTORY", status: "DONE", count: 7 },
    ];
    expect(kindCounts(counts, "TICKS")).toEqual({ done: 105, remaining: 21 });
    expect(kindCounts(counts, "DAILY_HISTORY")).toEqual({
      done: 7,
      remaining: 0,
    });
    expect(kindCounts(counts, "DISCOVER_DAY")).toEqual({
      done: 0,
      remaining: 0,
    });
  });
});

describe("logWindowMinutes", () => {
  it("is zero with fewer than two lines or a non-positive span", () => {
    expect(logWindowMinutes([])).toBe(0);
    expect(logWindowMinutes([line("TICKS", "DONE", T0)])).toBe(0);
    expect(
      logWindowMinutes([line("TICKS", "DONE", T10), line("TICKS", "DONE", T0)]),
    ).toBe(0);
  });

  it("measures the span between first and last line", () => {
    expect(
      logWindowMinutes([line("TICKS", "DONE", T0), line("TICKS", "DONE", T10)]),
    ).toBe(10);
  });
});

describe("kindRatePerMinute", () => {
  it("counts only that kind's completions over the window", () => {
    const lines = [
      line("TICKS", "DONE", T0),
      line("TICKS", "DONE", "2026-10-17T05:05:00.000Z"),
      line("TICKS", "RETRY", "2026-10-17T05:06:00.000Z"),
      line("DAILY_HISTORY", "DONE", "2026-10-17T05:07:00.000Z"),
      line("TICKS", "DONE", T10),
    ];
    // 3 tick completions in 10 minutes
    expect(kindRatePerMinute(lines, "TICKS", 10)).toBeCloseTo(0.3);
    expect(kindRatePerMinute(lines, "DAILY_HISTORY", 10)).toBeCloseTo(0.1);
    expect(kindRatePerMinute(lines, "TICKS", 0)).toBe(0);
  });
});

describe("kindEtaSec", () => {
  it("is zero when nothing remains and null when unmeasured", () => {
    expect(kindEtaSec(0, 5)).toBe(0);
    expect(kindEtaSec(10, 0)).toBeNull();
  });

  it("extrapolates remaining work at the observed rate", () => {
    // 120 jobs at 60/min = 2 minutes = 120 s
    expect(kindEtaSec(120, 60)).toBe(120);
  });
});

describe("isoDay", () => {
  it("keeps only the calendar day and tolerates missing or invalid dates", () => {
    expect(isoDay(new Date("2026-10-17T00:00:00.000Z"))).toBe("2026-10-17");
    expect(isoDay(null)).toBeNull();
    expect(isoDay(new Date("not-a-date"))).toBeNull();
  });
});

describe("buildCrawlProgress", () => {
  const counts: KindStatusCount[] = [
    { kind: "DISCOVER_DAY", status: "DONE", count: 10 },
    { kind: "TICKS", status: "DONE", count: 100 },
    { kind: "TICKS", status: "PENDING", count: 30 },
  ];

  it("returns null when no kind has any job", () => {
    expect(buildCrawlProgress([], [])).toBeNull();
  });

  it("reports cumulative done/total and a per-kind ETA from the window", () => {
    const lines = [
      line("TICKS", "DONE", T0),
      line("TICKS", "DONE", "2026-10-17T05:05:00.000Z"),
      line("TICKS", "DONE", T10),
    ];
    const progress = buildCrawlProgress(counts, lines);
    expect(progress).not.toBeNull();
    const ticks = progress!.kinds.find((row) => row.kind === "TICKS")!;
    expect(ticks.done).toBe(100);
    expect(ticks.remaining).toBe(30);
    expect(ticks.total).toBe(130);
    // 3 completions / 10 min = 0.3/min; 30 remaining / 0.3 = 100 min = 6000 s
    expect(ticks.etaSec).toBe(6000);
    const discover = progress!.kinds.find(
      (row) => row.kind === "DISCOVER_DAY",
    )!;
    expect(discover.total).toBe(10);
    expect(discover.etaSec).toBe(0);
    // only ticks has work left and it is measured, so the overall equals it
    expect(progress!.etaSec).toBe(6000);
    // no span was passed, so the panel has no dates to show
    expect(progress!.dateFrom).toBeNull();
    expect(progress!.dateTo).toBeNull();
  });

  it("carries the queue's date span as ISO calendar days", () => {
    const progress = buildCrawlProgress(counts, [], {
      from: new Date("2024-03-20T00:00:00.000Z"),
      to: new Date("2026-11-16T00:00:00.000Z"),
    })!;
    expect(progress.dateFrom).toBe("2024-03-20");
    expect(progress.dateTo).toBe("2026-11-16");
  });

  it("withholds the overall ETA while a kind with work left is unmeasured", () => {
    const withDaily: KindStatusCount[] = [
      ...counts,
      { kind: "DAILY_HISTORY", status: "PENDING", count: 4 },
    ];
    // window has only tick completions, so daily history has no measured rate
    const lines = [line("TICKS", "DONE", T0), line("TICKS", "DONE", T10)];
    const progress = buildCrawlProgress(withDaily, lines)!;
    const daily = progress.kinds.find((row) => row.kind === "DAILY_HISTORY")!;
    expect(daily.etaSec).toBeNull();
    expect(progress.etaSec).toBeNull();
  });

  it("is complete (eta 0) when every kind has nothing left", () => {
    const done: KindStatusCount[] = [
      { kind: "TICKS", status: "DONE", count: 100 },
    ];
    const progress = buildCrawlProgress(done, [])!;
    expect(progress.etaSec).toBe(0);
    expect(progress.kinds.find((row) => row.kind === "TICKS")!.etaSec).toBe(0);
  });
});
