import { describe, expect, it } from "vitest";
import { decideWorkerState } from "./worker";
import { allowedKinds } from "./work";
import { isWorkerAlive } from "@/lib/control";

const open = {
  blocked: false,
  blockedReason: null,
  desiredState: "RUNNING" as const,
  diskFreeGb: 40,
  minFreeDiskGb: 10,
  marketHours: false,
  inSchedule: true,
};

describe("decideWorkerState", () => {
  it("runs when every guard passes", () => {
    expect(decideWorkerState(open)).toEqual({
      state: "RUNNING",
      shouldRun: true,
      reason: null,
    });
  });

  it("checks the guards in the documented order", () => {
    expect(
      decideWorkerState({
        ...open,
        blocked: true,
        blockedReason: "403",
        desiredState: "PAUSED",
        diskFreeGb: 1,
        marketHours: true,
        inSchedule: false,
      }).state,
    ).toBe("BLOCKED");

    expect(
      decideWorkerState({
        ...open,
        desiredState: "PAUSED",
        diskFreeGb: 1,
        marketHours: true,
        inSchedule: false,
      }).state,
    ).toBe("PAUSED");

    expect(
      decideWorkerState({
        ...open,
        diskFreeGb: 9.9,
        marketHours: true,
        inSchedule: false,
      }).state,
    ).toBe("DISK_LOW");

    expect(
      decideWorkerState({ ...open, marketHours: true, inSchedule: false })
        .state,
    ).toBe("IDLE_MARKET_HOURS");

    expect(decideWorkerState({ ...open, inSchedule: false }).state).toBe(
      "IDLE_SCHEDULE",
    );
  });

  it("names the reason so the UI can explain which guard holds the worker", () => {
    const paused = decideWorkerState({ ...open, desiredState: "PAUSED" });
    expect(paused.shouldRun).toBe(false);
    expect(paused.reason).toContain("paused");
  });
});

describe("allowedKinds", () => {
  it("uses every configured kind when the control row sets none", () => {
    expect(allowedKinds(["TICKS", "DISCOVER_DAY"], [])).toEqual([
      "TICKS",
      "DISCOVER_DAY",
    ]);
    expect(allowedKinds(["TICKS", "DISCOVER_DAY"], null)).toEqual([
      "TICKS",
      "DISCOVER_DAY",
    ]);
  });

  it("intersects with the control row so the UI can narrow the worker", () => {
    expect(allowedKinds(["TICKS", "DISCOVER_DAY"], ["TICKS"])).toEqual([
      "TICKS",
    ]);
  });
});

describe("isWorkerAlive", () => {
  it("is alive only while the heartbeat is under 30 seconds old", () => {
    const now = new Date("2026-10-26T10:00:00Z");
    expect(isWorkerAlive(new Date(now.getTime() - 29_000), now)).toBe(true);
    expect(isWorkerAlive(new Date(now.getTime() - 31_000), now)).toBe(false);
    expect(isWorkerAlive(null, now)).toBe(false);
  });
});
