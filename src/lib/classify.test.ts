import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyInstrument, parseOptionName } from "./classify";
import { jalaliYmdToIso } from "./jalali";
import { parseInstrumentInfo, parseInstrumentsHistoryInDay } from "./parse";

const fixtures = path.join(process.cwd(), "fixtures/raw");

function readFixture(name: string): string {
  return readFileSync(path.join(fixtures, name), "utf8");
}

describe("jalaliYmdToIso", () => {
  it("matches option-watch endDate for ضهرم 1405/07/29", () => {
    expect(jalaliYmdToIso(1405, 7, 29)).toBe("2026-10-21");
  });

  it("matches the documented start of 1402", () => {
    expect(jalaliYmdToIso(1402, 1, 1)).toBe("2023-03-21");
  });
});

describe("parseOptionName", () => {
  it("reads type, underlying, strike and Jalali expiry from lVal30", () => {
    const parsed = parseOptionName("اختيارخ اهرم-28000-1405/07/29");
    expect(parsed).toEqual({
      optionType: "CALL",
      underlyingHint: "اهرم",
      strike: 28000,
      expiryIso: "2026-10-21",
    });
  });

  it("accepts compact Jalali dates", () => {
    const parsed = parseOptionName("اختيارخ اطلس-85000-14050511");
    expect(parsed?.optionType).toBe("CALL");
    expect(parsed?.strike).toBe(85000);
    expect(parsed?.expiryIso).toBe(jalaliYmdToIso(1405, 5, 11));
  });

  it("treats two-digit years as 14xx (1402 sample: 02/04/14)", () => {
    const parsed = parseOptionName("اختيارخ فيروزه-28000-02/04/14");
    expect(parsed).toMatchObject({
      optionType: "CALL",
      underlyingHint: "فيروزه",
      strike: 28000,
      expiryIso: jalaliYmdToIso(1402, 4, 14),
    });
  });

  it("parses a 1402 expired-contract name", () => {
    const parsed = parseOptionName("اختيارخ شتران-4000-1402/03/28");
    expect(parsed?.optionType).toBe("CALL");
    expect(parsed?.underlyingHint).toBe("شتران");
    expect(parsed?.expiryIso).toBe(jalaliYmdToIso(1402, 3, 28));
  });

  it("accepts two-digit Jalali years", () => {
    const parsed = parseOptionName("اختيارخ تاصيكو-43520-05/09/04");
    expect(parsed).toMatchObject({
      optionType: "CALL",
      underlyingHint: "تاصيكو",
      strike: 43520,
    });
    expect(parsed?.expiryIso).toBe(jalaliYmdToIso(1405, 9, 4));
  });
});

describe("classifyInstrument", () => {
  it("marks the ضهرم call fixture as CALL", () => {
    const info = parseInstrumentInfo(
      readFixture("instrument-info-option-zharom.json"),
    );
    const classified = classifyInstrument(info);
    expect(classified.kind).toBe("CALL");
    if (classified.kind === "CALL") {
      expect(classified.strike).toBe(28000);
      expect(classified.expiryIso).toBe("2026-10-21");
      expect(classified.underlyingHint).toBe("اهرم");
    }
  });

  it("marks the طهرم put fixture as PUT", () => {
    const info = parseInstrumentInfo(
      readFixture("instrument-info-option-tharom.json"),
    );
    expect(classifyInstrument(info).kind).toBe("PUT");
  });

  it("rejects stock and ETF fixtures", () => {
    const stock = parseInstrumentInfo(
      readFixture("instrument-info-stock-shepna.json"),
    );
    const etf = parseInstrumentInfo(
      readFixture("instrument-info-etf-ahrom.json"),
    );
    expect(classifyInstrument(stock).kind).toBe("NOT_OPTION");
    expect(classifyInstrument(etf).kind).toBe("NOT_OPTION");
  });
});

describe("parseInstrumentsHistoryInDay", () => {
  it("keeps every raw insCode digit string, including 17-digit ids", () => {
    const raw = gunzipSync(
      readFileSync(
        path.join(fixtures, "instruments-history-in-day-20261017.json.gz"),
      ),
    ).toString("utf8");
    const fromText = [...raw.matchAll(/"insCode"\s*:\s*(\d+)/g)].map(
      (match) => match[1],
    );
    expect(fromText.some((id) => id.length >= 17)).toBe(true);
    const rows = parseInstrumentsHistoryInDay(raw);
    expect(rows.map((row) => row.insCode)).toEqual(fromText);
    expect(
      rows.filter((row) => row.name.startsWith("اختيار")).length,
    ).toBeGreaterThan(500);
  });
});
