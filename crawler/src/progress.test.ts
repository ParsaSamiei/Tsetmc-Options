import { describe, expect, it } from "vitest";
import type { PostProgress } from "@/lib/postProgress";
import { PostProgressTracker } from "./progress";

/** Let the fire-and-forget sink promises (and their .finally) settle. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

function harness() {
  let now = 1_000_000;
  const writes: (PostProgress | null)[] = [];
  const tracker = new PostProgressTracker(
    async (p) => {
      writes.push(p);
    },
    () => now,
  );
  return {
    tracker,
    writes,
    advance: (ms: number) => {
      now += ms;
    },
    last: () => writes[writes.length - 1] as PostProgress,
  };
}

describe("PostProgressTracker", () => {
  it("names the totals and publishes them immediately", async () => {
    const h = harness();
    h.tracker.setTotals(100, 8);
    await settle();
    expect(h.last().clean.total).toBe(100);
    expect(h.last().candles.total).toBe(8);
    expect(h.last().stage).toBe("clean");
  });

  it("counts clean files and candle steps as they finish", async () => {
    const h = harness();
    h.tracker.setTotals(2, 4);
    h.tracker.cleanFile();
    h.tracker.cleanFile();
    h.tracker.stage("candles");
    h.tracker.candleStep();
    h.advance(3_000); // pass the throttle so the step is published
    h.tracker.candleStep();
    await settle();
    expect(h.last().clean.done).toBe(2);
    expect(h.last().candles.done).toBe(2);
  });

  it("banks elapsed time into the stage being left, not the one entered", async () => {
    const h = harness();
    h.tracker.setTotals(1, 4);
    h.advance(5_000); // 5 s of cleaning
    h.tracker.stage("candles");
    h.advance(2_000); // 2 s of candles
    h.tracker.stage("maintenance");
    await settle();
    expect(h.last().clean.ms).toBe(5_000);
    expect(h.last().candles.ms).toBe(2_000);
    expect(h.last().stage).toBe("maintenance");
  });

  it("does not crash or accumulate pace on the maintenance tail", async () => {
    const h = harness();
    h.tracker.setTotals(1, 4);
    h.tracker.stage("maintenance");
    h.advance(9_000);
    h.tracker.finish();
    await settle();
    expect(h.last().stage).toBe("maintenance");
    expect(h.last().clean.ms).toBe(0);
    expect(h.last().candles.ms).toBe(0);
  });

  it("throttles per-unit flushes but always publishes a stage change", async () => {
    const h = harness();
    h.tracker.setTotals(100, 4);
    await settle();
    const before = h.writes.length;
    h.tracker.cleanFile(); // within the throttle window
    h.tracker.cleanFile();
    await settle();
    expect(h.writes.length).toBe(before); // no extra write yet
    h.tracker.stage("candles"); // forced
    await settle();
    expect(h.writes.length).toBe(before + 1);
  });

  it("survives a failing sink without throwing into the rebuild", async () => {
    let now = 0;
    const tracker = new PostProgressTracker(
      async () => {
        throw new Error("db down");
      },
      () => now,
    );
    tracker.setTotals(1, 4);
    now += 3_000;
    tracker.cleanFile();
    tracker.finish();
    await settle();
    // reaching here without an unhandled rejection is the assertion
    expect(true).toBe(true);
  });
});
