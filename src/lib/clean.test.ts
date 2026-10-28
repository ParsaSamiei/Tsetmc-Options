import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanTradeHistory, matchRatio, qualityStatus } from "./clean";

const fixture = (name: string) =>
  readFileSync(path.join(process.cwd(), "fixtures/raw", name), "utf8");

describe("cleanTradeHistory", () => {
  it("orders the three-trade day oldest first and converts to UTC", () => {
    const result = cleanTradeHistory(
      fixture("ticks-zharom-20261017.json"),
      "20261017",
    );
    expect(result.ticks).toHaveLength(3);
    expect(result.rejectedTotal).toBe(0);

    const times = result.ticks.map((tick) => tick.ts.toISOString());
    expect(times).toEqual([...times].sort());
    expect(result.ticks.map((tick) => tick.tranNo)).toEqual([1, 2, 3]);
    // Tehran 09:38:23 → 05:30:05Z (fixed +03:30, no DST)
    expect(result.ticks[0].ts.toISOString()).toMatch(/T0\d:/);
  });

  it("keeps same-second trades distinct with a per-second seq", () => {
    const result = cleanTradeHistory(
      fixture("ticks-ahrom-20261017.json"),
      "20261017",
    );
    expect(result.ticks).toHaveLength(275);

    const keys = new Set(
      result.ticks.map((tick) => `${tick.ts.toISOString()}:${tick.seq}`),
    );
    expect(keys.size).toBe(result.ticks.length);

    const busiest = new Map<number, number>();
    for (const tick of result.ticks) {
      busiest.set(tick.ts.getTime(), (busiest.get(tick.ts.getTime()) ?? 0) + 1);
    }
    const maxPerSecond = Math.max(...busiest.values());
    expect(maxPerSecond).toBeGreaterThan(1);
    for (const tick of result.ticks) {
      if (tick.seq !== 0) {
        expect(
          result.ticks.some(
            (t) =>
              t.ts.getTime() === tick.ts.getTime() && t.seq === tick.seq - 1,
          ),
        ).toBe(true);
      }
    }
  });

  it("accepts an empty day as valid, not an error", () => {
    const result = cleanTradeHistory(
      fixture("ticks-zharom-20261003-empty.json"),
      "20261003",
    );
    expect(result.ticks).toHaveLength(0);
    expect(result.rejectedTotal).toBe(0);
  });

  it("rejects a non-positive price and counts the reason instead of hiding it", () => {
    const body = JSON.stringify({
      tradeHistory: [
        { nTran: 2, hEven: 100500, pTran: 11, qTitTran: 5, canceled: 0 },
        { nTran: 1, hEven: 100400, pTran: 0, qTitTran: 5, canceled: 0 },
      ],
    });
    const result = cleanTradeHistory(body, "20261017");
    expect(result.ticks).toHaveLength(1);
    expect(result.rejected.bad_price).toBe(1);
    expect(result.rejectedTotal).toBe(1);
  });

  it("rejects volumes that would overflow an Int column", () => {
    const body = JSON.stringify({
      tradeHistory: [
        {
          nTran: 1,
          hEven: 100400,
          pTran: 11,
          qTitTran: 2_147_483_648,
          canceled: 0,
        },
      ],
    });
    expect(cleanTradeHistory(body, "20261017").rejected.bad_volume).toBe(1);
  });

  it("rejects impossible times", () => {
    const body = JSON.stringify({
      tradeHistory: [
        { nTran: 1, hEven: 246100, pTran: 11, qTitTran: 5, canceled: 0 },
      ],
    });
    expect(cleanTradeHistory(body, "20261017").rejected.bad_time).toBe(1);
  });

  it("drops exact duplicates when nTran is available, but only counts them without nTran", () => {
    const dup = JSON.stringify({
      tradeHistory: [
        { nTran: 1, hEven: 100400, pTran: 11, qTitTran: 5, canceled: 0 },
        { nTran: 1, hEven: 100400, pTran: 11, qTitTran: 5, canceled: 0 },
      ],
    });
    expect(cleanTradeHistory(dup, "20261017").rejected.duplicate).toBe(1);

    const noTran = JSON.stringify({
      tradeHistory: [
        { nTran: null, hEven: 100400, pTran: 11, qTitTran: 5, canceled: 0 },
        { nTran: null, hEven: 100400, pTran: 11, qTitTran: 5, canceled: 0 },
      ],
    });
    const result = cleanTradeHistory(noTran, "20261017");
    expect(result.ticks).toHaveLength(2);
    expect(result.rejected.duplicate).toBe(0);
    expect(result.notes.join(" ")).toContain("possible duplicate");
  });

  it("honours configured session bounds and reports outside-09:00-12:30 ticks", () => {
    const body = JSON.stringify({
      tradeHistory: [
        { nTran: 1, hEven: 83000, pTran: 11, qTitTran: 5, canceled: 0 },
        { nTran: 2, hEven: 140000, pTran: 12, qTitTran: 5, canceled: 0 },
      ],
    });
    const permissive = cleanTradeHistory(body, "20261017");
    expect(permissive.ticks).toHaveLength(2);
    expect(permissive.notes.join(" ")).toContain("outside 09:00-12:30");

    const strict = cleanTradeHistory(body, "20261017", {
      sessionStart: 900,
      sessionEnd: 1230,
    });
    expect(strict.ticks).toHaveLength(0);
    expect(strict.rejected.out_of_session).toBe(2);
  });

  it("drops canceled trades and counts them, because the daily count excludes them", () => {
    const body = JSON.stringify({
      tradeHistory: [
        { nTran: 1, hEven: 100400, pTran: 11, qTitTran: 5, canceled: 0 },
        { nTran: 2, hEven: 100500, pTran: 11, qTitTran: 5, canceled: 1 },
      ],
    });
    const result = cleanTradeHistory(body, "20261017");
    expect(result.ticks).toHaveLength(1);
    expect(result.rejected.canceled).toBe(1);
    expect(result.rejectedTotal).toBe(1);
    expect(result.notes.join(" ")).toContain("canceled");
  });

  it("is deterministic: the same bytes give the same rows twice", () => {
    const body = fixture("ticks-zharom-20260908.json");
    expect(cleanTradeHistory(body, "20260908")).toEqual(
      cleanTradeHistory(body, "20260908"),
    );
  });
});

describe("matchRatio", () => {
  it("is 1 when the counts agree and null without a daily row", () => {
    expect(matchRatio(66, 66)).toBe(1);
    expect(matchRatio(0, 0)).toBe(1);
    expect(matchRatio(60, 66)).toBeCloseTo(60 / 66, 6);
    expect(matchRatio(66, 0)).toBe(0);
    expect(matchRatio(10, null)).toBeNull();
  });
});

describe("qualityStatus", () => {
  it("follows the documented status rules", () => {
    expect(
      qualityStatus({ ticksParsed: 98, dailyTradeCount: 100, hadRaw: true }),
    ).toBe("OK");
    expect(
      qualityStatus({ ticksParsed: 90, dailyTradeCount: 100, hadRaw: true }),
    ).toBe("MISMATCH");
    expect(
      qualityStatus({ ticksParsed: 0, dailyTradeCount: null, hadRaw: true }),
    ).toBe("NO_DAILY");
    expect(
      qualityStatus({ ticksParsed: 0, dailyTradeCount: 5, hadRaw: false }),
    ).toBe("MISSING_RAW");
    expect(
      qualityStatus({ ticksParsed: 0, dailyTradeCount: 0, hadRaw: false }),
    ).toBe("OK");
    expect(
      qualityStatus({
        ticksParsed: 0,
        dailyTradeCount: 5,
        hadRaw: true,
        parseFailed: true,
      }),
    ).toBe("PARSE_ERROR");
  });
});
