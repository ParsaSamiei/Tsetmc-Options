import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseInstrumentsHistoryInDay, parseOptionMarketWatch } from "./parse";
import {
  matchCashUnderlying,
  underlyingsFromDiscoverDay,
  underlyingsFromWatch,
  unionUnderlyingSeeds,
} from "./underlying";

const fixtures = path.join(process.cwd(), "fixtures/raw");

function readGzip(name: string): string {
  return gunzipSync(readFileSync(path.join(fixtures, name))).toString("utf8");
}

describe("matchCashUnderlying", () => {
  it("maps جوانه.ك to جوانه كوچك on the 2026-10-17 discover day", () => {
    const rows = parseInstrumentsHistoryInDay(
      readGzip("instruments-history-in-day-20261017.json.gz"),
    );
    const cash = rows.filter((row) => !row.name.startsWith("اختيار"));
    const match = matchCashUnderlying("جوانه.ك", cash);
    expect(match?.row.symbol).toBe("جوانه كوچك");
    expect(match?.row.insCode).toBe("67455383896188985");
    expect(match?.via).toBe("prefix-symbol");
  });
});

describe("union of watch + discover day", () => {
  it("unions watch + one discover day without dropping names", () => {
    const day = parseInstrumentsHistoryInDay(
      readGzip("instruments-history-in-day-20261017.json.gz"),
    );
    const watch = parseOptionMarketWatch(
      readGzip("option-market-watch-1.json.gz"),
    );
    const fromDay = underlyingsFromDiscoverDay(day);
    expect(fromDay.unmatchedHints).toEqual([]);
    const union = unionUnderlyingSeeds(
      fromDay.seeds,
      underlyingsFromWatch(watch),
    );
    // Course slides say 25; this snapshot's union is 26 (watch-only شپنا+تابان
    // plus eight discover-only names). Do not drop a name to hit 25.
    expect(union.length).toBe(26);
    const symbols = union.map((row) => row.symbol);
    expect(symbols).toContain("شپنا");
    expect(symbols).toContain("اهرم");
    expect(symbols).toContain("جوانه كوچك");
  });
});
