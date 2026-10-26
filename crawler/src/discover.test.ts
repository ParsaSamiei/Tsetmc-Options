import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { parseOptionName } from "@/lib/classify";
import {
  isOptionCandidate,
  parseInstrumentsHistoryInDay,
  parseOptionMarketWatch,
} from "@/lib/parse";
import { processDiscoverDay } from "./discover";

const fixtures = path.join(process.cwd(), "fixtures/raw");

describe("discover fixtures", () => {
  it("finds option candidates and expired-looking names on 2026-10-17", () => {
    const raw = gunzipSync(
      readFileSync(
        path.join(fixtures, "instruments-history-in-day-20261017.json.gz"),
      ),
    ).toString("utf8");
    const rows = parseInstrumentsHistoryInDay(raw);
    const options = rows.filter(isOptionCandidate);
    expect(rows.length).toBeGreaterThan(2000);
    expect(options.length).toBeGreaterThan(500);
    const hints = new Set(
      options
        .map((row) => parseOptionName(row.name)?.underlyingHint)
        .filter((name): name is string => Boolean(name)),
    );
    expect(hints.size).toBeGreaterThanOrEqual(18);
  });

  it("finds expired 1402 option names on 2023-06-14", () => {
    const raw = gunzipSync(
      readFileSync(
        path.join(fixtures, "instruments-history-in-day-20230614.json.gz"),
      ),
    ).toString("utf8");
    const rows = parseInstrumentsHistoryInDay(raw);
    const options = rows.filter(isOptionCandidate);
    expect(options.length).toBeGreaterThan(200);
    expect(options.some((row) => row.name.includes("1402"))).toBe(true);
    expect(options.filter((row) => parseOptionName(row.name)).length).toBe(
      options.length,
    );
  });

  it("reads 18 underlyings from the option-watch fixture", () => {
    const raw = gunzipSync(
      readFileSync(path.join(fixtures, "option-market-watch-1.json.gz")),
    ).toString("utf8");
    const rows = parseOptionMarketWatch(raw);
    const uas = new Set(rows.map((row) => row.uaInsCode));
    expect(rows.length).toBe(655);
    expect(uas.size).toBe(18);
  });

  it("matches the ضهرم7054 / طهرم7054 sample against option-watch", () => {
    const raw = gunzipSync(
      readFileSync(path.join(fixtures, "option-market-watch-1.json.gz")),
    ).toString("utf8");
    const pair = parseOptionMarketWatch(raw).find(
      (row) => row.insCodeC === "637801642303120",
    );
    expect(pair).toMatchObject({
      insCodeP: "3601271742898640",
      uaSymbol: "اهرم",
      strike: 28000,
      endDate: "20261021",
      contractSize: 1000,
    });
  });

  it("offline dry-run counts the 2026-10-17 fixture without a database", async () => {
    const result = await processDiscoverDay({
      prisma: {} as PrismaClient,
      rawRoot: "/tmp",
      yyyymmdd: "20261017",
      offline: true,
      dryRun: true,
      baseUrl: "https://cdn.tsetmc.com",
    });
    expect(result.seen).toBe(2201);
    expect(result.candidates).toBeGreaterThan(500);
    expect(result.classified).toBe(result.candidates);
  });
});
