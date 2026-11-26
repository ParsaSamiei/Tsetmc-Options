import { describe, expect, it } from "vitest";
import {
  parsePostProgress,
  postEtaSec,
  stageComplete,
  stageEtaSec,
  type PostProgress,
  type StageProgress,
} from "./postProgress";

function stage(done: number, total: number, ms: number): StageProgress {
  return { done, total, ms };
}

function progress(overrides: Partial<PostProgress> = {}): PostProgress {
  return {
    startedAt: "2026-11-17T03:00:00.000Z",
    stage: "clean",
    clean: stage(0, 0, 0),
    candles: stage(0, 0, 0),
    updatedAt: "2026-11-17T03:00:00.000Z",
    ...overrides,
  };
}

describe("stageEtaSec", () => {
  it("extrapolates the observed pace over the remaining units", () => {
    // 10 of 100 files in 10 s -> 1 s/file -> 90 files left = 90 s.
    expect(stageEtaSec(stage(10, 100, 10_000))).toBe(90);
  });

  it("is unknown before the first unit completes", () => {
    expect(stageEtaSec(stage(0, 100, 0))).toBeNull();
    expect(stageEtaSec(stage(0, 100, 500))).toBeNull();
  });

  it("is unknown when no work was named", () => {
    expect(stageEtaSec(stage(0, 0, 0))).toBeNull();
  });

  it("is zero once the stage is complete", () => {
    expect(stageEtaSec(stage(100, 100, 10_000))).toBe(0);
    expect(stageComplete(stage(100, 100, 10_000))).toBe(true);
    expect(stageComplete(stage(99, 100, 10_000))).toBe(false);
    expect(stageComplete(stage(0, 0, 0))).toBe(false);
  });
});

describe("postEtaSec", () => {
  it("sums the remaining stages once both have a pace", () => {
    const eta = postEtaSec(
      progress({
        clean: stage(50, 100, 10_000), // 50 left × 200 ms = 10 s
        candles: stage(1, 4, 30_000), // 3 left × 30 s = 90 s
      }),
    );
    expect(eta).toEqual({ clean: 10, candles: 90, total: 100 });
  });

  it("treats a completed stage as zero remaining", () => {
    const eta = postEtaSec(
      progress({
        clean: stage(100, 100, 10_000),
        candles: stage(1, 4, 30_000),
      }),
    );
    expect(eta).toEqual({ clean: 0, candles: 90, total: 90 });
  });

  it("withholds the total while an unfinished stage has no pace yet", () => {
    const eta = postEtaSec(
      progress({
        clean: stage(50, 100, 10_000),
        candles: stage(0, 4, 0),
      }),
    );
    expect(eta.clean).toBe(10);
    expect(eta.candles).toBeNull();
    expect(eta.total).toBeNull();
  });
});

describe("parsePostProgress", () => {
  it("accepts a well-formed row", () => {
    const row = progress({ clean: stage(1, 2, 300) });
    expect(parsePostProgress(row)).toEqual(row);
  });

  it("rejects malformed JSON shapes instead of crashing the status page", () => {
    expect(parsePostProgress(null)).toBeNull();
    expect(parsePostProgress("clean")).toBeNull();
    expect(parsePostProgress({})).toBeNull();
    expect(parsePostProgress({ ...progress(), stage: "fetch" })).toBeNull();
    expect(
      parsePostProgress({
        ...progress(),
        clean: { done: -1, total: 2, ms: 0 },
      }),
    ).toBeNull();
    expect(
      parsePostProgress({ ...progress(), candles: { done: 1, total: 2 } }),
    ).toBeNull();
    expect(parsePostProgress({ ...progress(), startedAt: 42 })).toBeNull();
  });
});
