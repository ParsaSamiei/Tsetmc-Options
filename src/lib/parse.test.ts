import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseClosingPriceDailyList,
  parseInstrumentInfo,
  parseTradeHistory,
  ticksAscending,
} from "./parse";
import { parseTsetmcJson, quoteWideIntegerIds } from "./tsetmc";

const fixtures = path.join(process.cwd(), "fixtures/raw");

function readFixture(name: string): string {
  return readFileSync(path.join(fixtures, name), "utf8");
}

function readGzipFixture(name: string): string {
  return gunzipSync(readFileSync(path.join(fixtures, name))).toString("utf8");
}

describe("quoteWideIntegerIds", () => {
  it("quotes 17-digit insCodes so JSON.parse cannot round them", () => {
    const raw = '{"insCode":72044846109864381}';
    expect(JSON.parse(raw).insCode).not.toBe("72044846109864381");
    const parsed = parseTsetmcJson<{ insCode: string }>(
      quoteWideIntegerIds(raw),
    );
    expect(parsed.insCode).toBe("72044846109864381");
  });

  it("leaves already-quoted insCodes alone", () => {
    const raw = '{"insCode":"637801642303120"}';
    expect(parseTsetmcJson<{ insCode: string }>(raw).insCode).toBe(
      "637801642303120",
    );
  });
});

describe("parseTradeHistory", () => {
  it("reads three trades newest-first matching daily zTotTran=3", () => {
    const ticks = parseTradeHistory(readFixture("ticks-zharom-20261017.json"));
    expect(ticks).toHaveLength(3);
    expect(ticks.map((t) => t.nTran)).toEqual([3, 2, 1]);
    expect(ticks[0]).toMatchObject({
      hEven: 120426,
      pTran: 41000,
      qTitTran: 5,
      canceled: 0,
    });
    expect(ticksAscending(ticks).map((t) => t.nTran)).toEqual([1, 2, 3]);
  });

  it("returns an empty list for a day with no trades", () => {
    const ticks = parseTradeHistory(
      readFixture("ticks-zharom-20261003-empty.json"),
    );
    expect(ticks).toEqual([]);
  });

  it("rejects an empty HTTP body (seen on transient 500s)", () => {
    expect(() => parseTradeHistory("")).toThrow(/empty body/);
  });

  it("matches daily trade count on a 1402 sample (66 ticks)", () => {
    const ticks = parseTradeHistory(readFixture("ticks-zmelat-20230614.json"));
    expect(ticks).toHaveLength(66);
    expect(ticks.every((t) => t.canceled === 0)).toBe(true);
  });

  it("keeps 275 ticks in one response for a busier contract-day", () => {
    const ticks = parseTradeHistory(
      readGzipFixture("ticks-ahrom-20261017.json.gz"),
    );
    expect(ticks).toHaveLength(275);
    const nTrans = ticks
      .map((t) => t.nTran)
      .filter((n): n is number => n !== null)
      .sort((a, b) => a - b);
    expect(nTrans[0]).toBe(1);
    expect(nTrans[nTrans.length - 1]).toBe(275);
  });
});

describe("parseClosingPriceDailyList", () => {
  it("maps zTotTran / qTotTran5J / prices on ضهرم", () => {
    const bars = parseClosingPriceDailyList(
      readFixture("daily-list-option-zharom-0.json"),
    );
    const day = bars.find((b) => b.dEven === 20261017);
    expect(day).toMatchObject({
      insCode: "637801642303120",
      tradeCount: 3,
      volume: 25,
      priceFirst: 41100,
      priceLast: 41000,
      priceClose: 41080,
      priceHigh: 41100,
      priceLow: 41000,
    });
    const empty = bars.find((b) => b.dEven === 20261013);
    expect(empty?.tradeCount).toBe(0);
  });

  it("parses the single-day endpoint too", () => {
    const bars = parseClosingPriceDailyList(
      readFixture("closing-daily-zharom-20261017.json"),
    );
    expect(bars).toHaveLength(1);
    expect(bars[0].tradeCount).toBe(3);
  });
});

describe("parseInstrumentInfo", () => {
  it("classifies a call option by yVal 311 and name", () => {
    const info = parseInstrumentInfo(
      readFixture("instrument-info-option-zharom.json"),
    );
    expect(info).toMatchObject({
      insCode: "637801642303120",
      symbol: "ضهرم7054",
      yVal: "311",
      typeCode: "311",
      flow: 3,
      contractSize: 1000,
    });
    expect(info.name.startsWith("اختيارخ")).toBe(true);
  });

  it("classifies a put option by yVal 312", () => {
    const info = parseInstrumentInfo(
      readFixture("instrument-info-option-tharom.json"),
    );
    expect(info.yVal).toBe("312");
    expect(info.symbol.startsWith("ط")).toBe(true);
    expect(info.name.startsWith("اختيارف")).toBe(true);
  });

  it("reads a stock and an underlying ETF without contract size", () => {
    const stock = parseInstrumentInfo(
      readFixture("instrument-info-stock-shepna.json"),
    );
    const etf = parseInstrumentInfo(
      readFixture("instrument-info-etf-ahrom.json"),
    );
    expect(stock.yVal).toBe("300");
    expect(stock.flow).toBe(1);
    expect(stock.contractSize).toBe(0);
    expect(etf.yVal).toBe("305");
    expect(etf.symbol).toBe("اهرم");
  });
});
