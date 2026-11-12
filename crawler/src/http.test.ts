import { describe, expect, it } from "vitest";
import { createFetcher } from "./http";

/** A fetch that never answers until the abort signal fires — the shape of a TSETMC stall. */
const hangingFetch: typeof fetch = (_url, init) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

describe("createFetcher timeout", () => {
  it("aborts a stalled request at the configured timeout", async () => {
    const fetcher = createFetcher({
      timeoutMs: 40,
      delayMs: 0,
      fetchImpl: hangingFetch,
    });
    const started = Date.now();
    const result = await fetcher(
      "https://cdn.tsetmc.com/api/Trade/GetTradeHistory",
    );
    expect(result.status).toBe(0);
    expect(result.kind).toBe("retryable");
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("lets a call shorten the timeout (first attempt of a queued job)", async () => {
    const fetcher = createFetcher({
      timeoutMs: 5000,
      delayMs: 0,
      fetchImpl: hangingFetch,
    });
    const started = Date.now();
    const result = await fetcher(
      "https://cdn.tsetmc.com/api/Trade/GetTradeHistory",
      { timeoutMs: 40 },
    );
    expect(result.status).toBe(0);
    expect(result.kind).toBe("retryable");
    // without the override this would wait the full 5 s default
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("lets a call extend the timeout (retry of a legitimately slow large file)", async () => {
    const slowFetch: typeof fetch = () =>
      new Promise((resolve) =>
        setTimeout(() => resolve(new Response("1;2;3")), 80),
      );
    const fetcher = createFetcher({
      timeoutMs: 40,
      delayMs: 0,
      fetchImpl: slowFetch,
    });
    const result = await fetcher(
      "https://cdn.tsetmc.com/api/Trade/GetTradeHistory",
      { timeoutMs: 1000 },
    );
    expect(result.status).toBe(200);
    expect(result.kind).toBe("ok");
    expect(result.body).toBe("1;2;3");
  });
});
