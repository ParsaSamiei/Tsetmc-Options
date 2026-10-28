import { describe, expect, it } from "vitest";
import {
  bucketIsTehranAligned,
  dailyCandles,
  isTimeframe,
  TIMEFRAMES,
  timeframeInterval,
  toChartCandles,
  type DailyBar,
} from "./candles";

describe("timeframes", () => {
  it("accepts only the four documented buckets", () => {
    expect(TIMEFRAMES).toEqual(["M1", "M5", "M15", "H1"]);
    expect(isTimeframe("M15")).toBe(true);
    expect(isTimeframe("D1")).toBe(false);
    expect(timeframeInterval("H1")).toBe("1 hour");
  });
});

describe("bucket alignment", () => {
  // 06:30Z is 10:00 Tehran: the hour candle must open there, not at 06:00Z
  const tenTehran = new Date("2026-10-17T06:30:00.000Z");
  const sixUtc = new Date("2026-10-17T06:00:00.000Z");
  const tenOhFiveTehran = new Date("2026-10-17T06:35:00.000Z");

  it("aligns hourly buckets to the Tehran clock", () => {
    expect(bucketIsTehranAligned(tenTehran, "H1")).toBe(true);
    expect(bucketIsTehranAligned(sixUtc, "H1")).toBe(false);
  });

  it("aligns five-minute buckets and accepts any minute for M1", () => {
    expect(bucketIsTehranAligned(tenOhFiveTehran, "M5")).toBe(true);
    expect(
      bucketIsTehranAligned(new Date("2026-10-17T06:32:00.000Z"), "M5"),
    ).toBe(false);
    expect(
      bucketIsTehranAligned(new Date("2026-10-17T06:32:00.000Z"), "M1"),
    ).toBe(true);
  });

  it("splits a series into the shape the chart library wants", () => {
    const rows = [
      {
        bucketStart: tenTehran,
        open: 10,
        high: 12,
        low: 9,
        close: 11,
        volume: 100,
        trades: 4,
      },
    ];
    const chart = toChartCandles(rows);
    expect(chart.candles[0]).toEqual({
      time: "2026-10-17T06:30:00.000Z",
      open: 10,
      high: 12,
      low: 9,
      close: 11,
    });
    expect(chart.volumes).toEqual([
      { time: "2026-10-17T06:30:00.000Z", volume: 100 },
    ]);
  });
});

describe("daily candles", () => {
  const bar = (over: Partial<DailyBar>): DailyBar => ({
    date: "2026-10-20T00:00:00.000Z",
    priceFirst: 10,
    priceLast: 12,
    priceClose: 11,
    priceHigh: 13,
    priceLow: 9,
    volume: 500,
    tradeCount: 7,
    ...over,
  });

  it("maps exchange daily bars, skipping untraded days and days after the selection", () => {
    const rows = [
      bar({
        date: "2026-10-18T00:00:00.000Z",
        tradeCount: 0,
        priceFirst: 0,
        priceClose: 0,
      }),
      bar({ date: "2026-10-19T00:00:00.000Z" }),
      bar({ date: "2026-10-21T00:00:00.000Z" }),
    ];
    expect(dailyCandles(rows, "2026-10-20")).toEqual([
      {
        bucketStart: "2026-10-19T00:00:00.000Z",
        open: 10,
        high: 13,
        low: 9,
        close: 11,
        volume: 500,
        trades: 7,
      },
    ]);
  });

  it("keeps the whole traded history up to the selection", () => {
    const rows = [
      bar({ date: "2026-10-17T00:00:00.000Z" }),
      bar({ date: "2026-10-18T00:00:00.000Z" }),
      bar({ date: "2026-10-19T00:00:00.000Z", volume: 9000, tradeCount: 3 }),
    ];
    const candles = dailyCandles(rows, "2026-10-20");
    expect(candles.map((candle) => candle.bucketStart)).toEqual([
      "2026-10-17T00:00:00.000Z",
      "2026-10-18T00:00:00.000Z",
      "2026-10-19T00:00:00.000Z",
    ]);
    expect(candles[2].volume).toBe(9000);
  });

  it("falls back to open/close extents and drops a day with no close price", () => {
    const rows = [
      bar({
        date: "2026-10-18T00:00:00.000Z",
        priceFirst: null,
        priceLast: null,
        priceClose: 20,
        priceHigh: null,
        priceLow: null,
      }),
      bar({
        date: "2026-10-19T00:00:00.000Z",
        priceClose: null,
        priceLast: null,
      }),
    ];
    expect(dailyCandles(rows, "2026-10-20")).toEqual([
      {
        bucketStart: "2026-10-18T00:00:00.000Z",
        open: 20,
        high: 20,
        low: 20,
        close: 20,
        volume: 500,
        trades: 7,
      },
    ]);
  });
});
