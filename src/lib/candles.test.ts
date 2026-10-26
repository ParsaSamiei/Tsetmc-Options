import { describe, expect, it } from "vitest";
import {
  bucketIsTehranAligned,
  isTimeframe,
  TIMEFRAMES,
  timeframeInterval,
  toChartCandles,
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
