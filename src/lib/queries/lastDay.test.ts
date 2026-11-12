import { afterAll, beforeAll, expect, it, type TestContext } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";
import { lastCrawlDay } from "./lastDay";

const PREVIOUS = new Date("2026-10-27T00:00:00.000Z");
const LATEST = new Date("2026-10-28T00:00:00.000Z");

let db: TestDatabase | null = null;
let prisma: PrismaClient | null = null;

beforeAll(async () => {
  if (!(await databaseAvailable())) return;
  db = await createTestDatabase();
  prisma = db.prisma;

  const car = await prisma.underlying.create({
    data: { insCode: "10000000000000000", symbol: "خودرو" },
    select: { id: true },
  });
  const fund = await prisma.underlying.create({
    data: { insCode: "10000000000000001", symbol: "شستا" },
    select: { id: true },
  });

  const call = await prisma.instrument.create({
    data: {
      insCode: "20000000000000001",
      symbol: "ضخود8059",
      optionType: "CALL",
      underlyingId: car.id,
      strike: 600,
      expiry: LATEST,
    },
    select: { id: true },
  });
  const put = await prisma.instrument.create({
    data: {
      insCode: "20000000000000002",
      symbol: "طخود8060",
      optionType: "PUT",
      underlyingId: car.id,
      strike: 650,
      expiry: new Date("2026-11-25T00:00:00.000Z"),
    },
    select: { id: true },
  });
  const other = await prisma.instrument.create({
    data: {
      insCode: "20000000000000003",
      symbol: "ضستا8060",
      optionType: "CALL",
      underlyingId: fund.id,
      strike: 3290,
      expiry: new Date("2026-11-04T00:00:00.000Z"),
    },
    select: { id: true },
  });
  // A contract with no daily bar at all must not appear in the day.
  await prisma.instrument.create({
    data: { insCode: "20000000000000004", symbol: "ضملت8074" },
  });

  const bar = (
    instrumentId: number,
    date: Date,
    values: {
      tradeCount: number | null;
      volume?: number | null;
      priceFirst?: number | null;
      priceLast?: number | null;
    },
  ) =>
    prisma!.dailyBar.create({
      data: {
        instrumentId,
        date,
        tradeCount: values.tradeCount,
        volume: values.volume ?? null,
        priceFirst: values.priceFirst ?? null,
        priceLast: values.priceLast ?? null,
      },
    });

  await bar(call.id, LATEST, {
    tradeCount: 100,
    volume: 5000,
    priceFirst: 40,
    priceLast: 50,
  });
  await bar(put.id, LATEST, {
    tradeCount: 20,
    volume: 1000,
    priceFirst: 10,
    priceLast: 5,
  });
  await bar(other.id, LATEST, {
    tradeCount: 5,
    volume: 100,
    priceFirst: null,
    priceLast: 171,
  });
  // Traded on the day, but with nothing: excluded by `tradeCount > 0`.
  await bar(other.id, PREVIOUS, { tradeCount: 0, volume: 0 });
  await bar(call.id, PREVIOUS, {
    tradeCount: 50,
    volume: 2500,
    priceFirst: 30,
    priceLast: 38,
  });
  await bar(put.id, PREVIOUS, { tradeCount: 10, volume: 500 });

  for (const [insCode, id] of [
    ["20000000000000001", call.id],
    ["20000000000000002", put.id],
  ] as const) {
    await prisma.rawFile.create({
      data: {
        kind: "TICKS",
        insCode,
        date: LATEST,
        path: `data/raw/${insCode}/2026/10/28.json.gz`,
        bytes: 312,
        sha256: insCode,
        httpStatus: 200,
        fetchedAt: new Date("2026-10-28T18:47:48.958Z"),
      },
    });
    await prisma.qualityReport.create({
      data: {
        instrumentId: id,
        date: LATEST,
        status: id === call.id ? "OK" : "MISMATCH",
        ticksParsed: id === call.id ? 100 : 18,
        ticksRejected: 3,
        dailyTradeCount: id === call.id ? 100 : 20,
        matchRatio: id === call.id ? 1 : 0.9,
      },
    });
  }
  await prisma.crawlJob.create({
    data: {
      key: `TICKS:20000000000000003:${LATEST.toISOString().slice(0, 10)}`,
      kind: "TICKS",
      insCode: "20000000000000003",
      date: LATEST,
      status: "PENDING",
    },
  });
});

afterAll(async () => {
  await db?.close();
});

it("reports the newest traded day, not the calendar day", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const last = await lastCrawlDay(prisma);
  expect(last.day).toBe("2026-10-28");
  expect(last.latest).toEqual({
    day: "2026-10-28",
    contracts: 3,
    trades: 125,
    volume: 6100,
  });
  expect(last.previous).toEqual({
    day: "2026-10-27",
    contracts: 2,
    trades: 60,
    volume: 3000,
  });
});

it("splits the day by option type and counts the underlyings", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const { totals } = await lastCrawlDay(prisma);
  expect(totals).toEqual({
    underlyings: 2,
    calls: 2,
    puts: 1,
    callTrades: 105,
    putTrades: 20,
    callVolume: 5100,
    putVolume: 1000,
    expiring: 1,
  });
});

it("orders the contracts by trades and the underlyings by activity", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const { top, byUnderlying } = await lastCrawlDay(prisma);
  expect(top.map((row) => row.symbol)).toEqual([
    "ضخود8059",
    "طخود8060",
    "ضستا8060",
  ]);
  expect(top[0]).toMatchObject({
    optionType: "CALL",
    strike: 600,
    expiry: "2026-10-28",
    underlying: "خودرو",
    priceFirst: 40,
    priceLast: 50,
    volume: 5000,
    trades: 100,
  });
  // A missing `priceFirst` stays null so the UI prints a dash instead of a fake change.
  expect(top[2].priceFirst).toBeNull();
  expect(byUnderlying).toEqual([
    { symbol: "خودرو", contracts: 2, trades: 120, volume: 6000 },
    { symbol: "شستا", contracts: 1, trades: 5, volume: 100 },
  ]);
});

it("says how complete the day is", async ({ skip }: TestContext) => {
  if (!prisma) return skip();
  const { crawl } = await lastCrawlDay(prisma);
  expect(crawl).toEqual({
    rawFiles: 2,
    cleaned: 2,
    pendingJobs: 1,
    ticksParsed: 118,
    ticksRejected: 6,
    ok: 1,
    mismatch: 1,
    other: 0,
    lastFetchAt: "2026-10-28T18:47:48.958Z",
  });
});

it("returns an empty panel when no day was ever crawled", async ({
  skip,
}: TestContext) => {
  if (!db || !prisma) return skip();
  await db.reset();
  const last = await lastCrawlDay(prisma);
  expect(last.day).toBeNull();
  expect(last.latest).toBeNull();
  expect(last.previous).toBeNull();
  expect(last.top).toEqual([]);
  expect(last.byUnderlying).toEqual([]);
  expect(last.crawl.ticksParsed).toBe(0);
  expect(last.crawl.lastFetchAt).toBeNull();
});
