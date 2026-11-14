import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { FetchFn } from "./http";
import { attemptTimeoutMs, buildJobRunner, type ClaimedJob } from "./runJob";

describe("attemptTimeoutMs", () => {
  it("gives the first attempt the short first budget", () => {
    expect(attemptTimeoutMs(1, 3000, 5000)).toBe(3000);
  });

  it("gives every retry the short retry budget", () => {
    expect(attemptTimeoutMs(2, 3000, 5000)).toBe(5000);
    expect(attemptTimeoutMs(6, 3000, 5000)).toBe(5000);
  });

  it("falls back to the fetcher default when a budget is not configured", () => {
    expect(attemptTimeoutMs(1, undefined, 5000)).toBeUndefined();
    expect(attemptTimeoutMs(3, 3000, undefined)).toBeUndefined();
    expect(attemptTimeoutMs(1, undefined, undefined)).toBeUndefined();
  });
});

describe("buildJobRunner timeout wiring", () => {
  const job = (attempts: number): ClaimedJob => ({
    id: 1,
    key: "TICKS:123:20261104",
    kind: "TICKS",
    insCode: "123",
    date: new Date("2026-11-04T00:00:00Z"),
    attempts,
  });

  /** dryRun returns right after the fetch, so the spy needs no database or disk. */
  function runnerWithSpy(firstTimeoutMs?: number, retryTimeoutMs?: number) {
    const calls: Array<{ url: string; timeoutMs?: number }> = [];
    const spy: FetchFn = async (url, opts) => {
      calls.push({ url, timeoutMs: opts?.timeoutMs });
      return { status: 200, body: "1;2;3", kind: "ok" };
    };
    const runner = buildJobRunner({
      prisma: {} as PrismaClient,
      rawRoot: "/unused",
      baseUrl: "https://cdn.tsetmc.com",
      fetch: spy,
      firstTimeoutMs,
      retryTimeoutMs,
      offline: false,
      dryRun: true,
    });
    return { runner, calls };
  }

  it("passes the first budget on the first attempt", async () => {
    const { runner, calls } = runnerWithSpy(3000, 5000);
    await runner(job(1));
    expect(calls).toHaveLength(1);
    expect(calls[0].timeoutMs).toBe(3000);
    expect(calls[0].url).toContain("/123/20261104/");
  });

  it("passes the retry budget on a retry", async () => {
    const { runner, calls } = runnerWithSpy(3000, 5000);
    await runner(job(2));
    expect(calls[0].timeoutMs).toBe(5000);
  });

  it("passes no override when no budget is configured", async () => {
    const { runner, calls } = runnerWithSpy();
    await runner(job(1));
    expect(calls[0].timeoutMs).toBeUndefined();
  });

  it("falls back to the fetcher default on a retry with no retry budget", async () => {
    const { runner, calls } = runnerWithSpy(3000);
    await runner(job(2));
    expect(calls[0].timeoutMs).toBeUndefined();
  });
});
