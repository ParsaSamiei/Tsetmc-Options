import { describe, expect, it } from "vitest";
import { backoffMs } from "@/lib/backoff";
import {
  classifyHttpBody,
  isTehranMarketHours,
  noteOutcome,
  createCircuit,
} from "@/lib/guards";

describe("backoffMs", () => {
  it("doubles from 2s and caps at 5 minutes", () => {
    expect(backoffMs(1)).toBe(2000);
    expect(backoffMs(2)).toBe(4000);
    expect(backoffMs(3)).toBe(8000);
    expect(backoffMs(20)).toBe(5 * 60 * 1000);
  });
});

describe("isTehranMarketHours", () => {
  // 2026-10-18 is a Sunday, a trading day.
  it("blocks 09:00–12:30 Tehran and allows 12:30", () => {
    expect(isTehranMarketHours(new Date("2026-10-18T05:30:00.000Z"))).toBe(
      true,
    );
    expect(isTehranMarketHours(new Date("2026-10-18T09:00:00.000Z"))).toBe(
      false,
    );
    expect(isTehranMarketHours(new Date("2026-10-18T05:29:00.000Z"))).toBe(
      false,
    );
  });

  it("runs all day Thursday and Friday, when the market is closed", () => {
    // 05:30Z = 09:00 Tehran, inside the window on a trading day.
    expect(isTehranMarketHours(new Date("2026-11-12T05:30:00.000Z"))).toBe(
      false,
    ); // Thursday
    expect(isTehranMarketHours(new Date("2026-11-13T05:30:00.000Z"))).toBe(
      false,
    ); // Friday
    expect(isTehranMarketHours(new Date("2026-11-14T05:30:00.000Z"))).toBe(
      true,
    ); // Saturday
  });
});

describe("classifyHttpBody", () => {
  it("treats 403/429 as blocked and 502 as retryable", () => {
    expect(classifyHttpBody(403, "{}")).toBe("blocked");
    expect(classifyHttpBody(429, "{}")).toBe("blocked");
    expect(classifyHttpBody(502, "<html>bad gateway</html>")).toBe("retryable");
    expect(classifyHttpBody(200, '{"tradeHistory":[]}')).toBe("ok");
  });
});

describe("circuit breaker", () => {
  it("trips after five blocked responses", () => {
    let circuit = createCircuit();
    for (let i = 0; i < 4; i += 1) {
      circuit = noteOutcome(circuit, "blocked", "403");
      expect(circuit.blocked).toBe(false);
    }
    circuit = noteOutcome(circuit, "blocked", "403");
    expect(circuit.blocked).toBe(true);
  });
});
