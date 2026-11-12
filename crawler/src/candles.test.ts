import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  type TestContext,
} from "vitest";
import { Prisma, type PrismaClient } from "@prisma/client";
import { bucketIsTehranAligned } from "@/lib/candles";
import { tehranLocalToUtc } from "@/lib/time";
import { buildCandles, dayBounds, tickFilter } from "./candles";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";

const DAY = "2026-10-17";
// Tehran wall clock -> UTC, all inside one session day
const TRADES = [
  { hEven: 113315, price: 41100, volume: 10 },
  { hEven: 120418, price: 41100, volume: 10 },
  { hEven: 120426, price: 41000, volume: 5 },
  { hEven: 120700, price: 40900, volume: 3 },
  { hEven: 120730, price: 40950, volume: 1 },
];

let db: TestDatabase | null = null;
let prisma: PrismaClient | null = null;
let instrumentId = 0;

beforeAll(async () => {
  if (!(await databaseAvailable())) return;
  db = await createTestDatabase();
  prisma = db.prisma;
  const instrument = await db.prisma.instrument.create({
    data: {
      insCode: "637801642303120",
      symbol: "ضهرم7054",
      optionType: "CALL",
      strike: 41000,
    },
    select: { id: true },
  });
  instrumentId = instrument.id;
  await db.prisma.tick.createMany({
    data: TRADES.map((trade, index) => ({
      instrumentId: instrument.id,
      ts: tehranLocalToUtc(2026, 10, 17, trade.hEven),
      seq: 0,
      price: trade.price,
      volume: trade.volume,
      tranNo: index + 1,
    })),
  });
});

afterAll(async () => {
  await db?.close();
});

async function candles(timeframe: "M1" | "M5" | "M15" | "H1") {
  if (!prisma) throw new Error("no test database");
  return prisma.candle.findMany({
    where: { timeframe, instrumentId },
    orderBy: { bucketStart: "asc" },
  });
}

it("buckets candles on Tehran boundaries, not UTC ones", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const summary = await buildCandles(prisma, {
    timeframe: "H1",
    dryRun: false,
  });
  expect(summary).toMatchObject({
    timeframe: "H1",
    buckets: 2,
    instruments: 1,
  });

  const rows = await candles("H1");
  expect(rows).toHaveLength(2);
  // 11:00 and 12:00 Tehran = 07:30Z and 08:30Z; a UTC-aligned bin would have said 07:00Z/08:00Z
  expect(rows.map((row) => row.bucketStart.toISOString())).toEqual([
    "2026-10-17T07:30:00.000Z",
    "2026-10-17T08:30:00.000Z",
  ]);
  for (const row of rows) {
    expect(bucketIsTehranAligned(row.bucketStart, "H1")).toBe(true);
  }
});

it("takes open from the first trade of the bucket and close from the last", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  await buildCandles(prisma, { timeframe: "M5", dryRun: false });
  const rows = await candles("M5");
  // 11:33, 12:04+12:04, 12:07+12:07 land in three different five-minute buckets
  expect(rows.map((row) => row.trades)).toEqual([1, 2, 2]);

  const middle = rows[1];
  expect(middle).toMatchObject({
    open: 41100,
    high: 41100,
    low: 41000,
    close: 41000,
    trades: 2,
  });
  expect(Number(middle.volume)).toBe(15);
  expect(bucketIsTehranAligned(middle.bucketStart, "M5")).toBe(true);

  const last = rows[2];
  expect(last).toMatchObject({
    open: 40900,
    high: 40950,
    low: 40900,
    close: 40950,
  });
});

it("builds every timeframe in one run and leaves one row per bucket", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  for (const tf of ["M1", "M5", "M15", "H1"] as const) {
    const summary = await buildCandles(prisma, {
      timeframe: tf,
      dryRun: false,
    });
    const rows = await candles(tf);
    expect(summary.buckets).toBe(rows.length);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(bucketIsTehranAligned(row.bucketStart, tf)).toBe(true);
    }
  }
  // M1 has one bucket per distinct minute: 11:33, 12:04, 12:07
  expect(await candles("M1")).toHaveLength(3);
  expect(await candles("M15")).toHaveLength(2);
});

it("is idempotent and re-cleaning cannot leave stale buckets", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const first = await buildCandles(prisma, { timeframe: "M1", dryRun: false });
  const again = await buildCandles(prisma, { timeframe: "M1", dryRun: false });
  expect(again.buckets).toBe(first.buckets);
  expect(await prisma.candle.count({ where: { timeframe: "M1" } })).toBe(
    first.buckets,
  );

  // the last minute stops trading; the rebuild must drop its candle
  const from = tehranLocalToUtc(2026, 10, 17, 120700);
  const to = tehranLocalToUtc(2026, 10, 17, 120800);
  await prisma.tick.deleteMany({
    where: { instrumentId, ts: { gte: from, lt: to } },
  });
  const rebuilt = await buildCandles(prisma, {
    timeframe: "M1",
    dryRun: false,
  });
  expect(rebuilt.buckets).toBe(2);
  expect(await prisma.candle.count({ where: { timeframe: "M1" } })).toBe(2);
});

it("--dry-run counts buckets without writing them", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const planned = await buildCandles(prisma, {
    timeframe: "M15",
    dryRun: true,
    ...dayBounds(DAY, DAY),
  });
  expect(planned).toMatchObject({ dryRun: true, rowsWritten: 0, buckets: 2 });
  expect(await prisma.candle.count({ where: { timeframe: "M15" } })).toBe(2);
});

it("restricts the rebuild to the requested day and contract", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const other = await prisma.instrument.create({
    data: { insCode: "637801642303121", symbol: "ضهرم7055", optionType: "PUT" },
    select: { id: true },
  });
  await prisma.tick.create({
    data: {
      instrumentId: other.id,
      ts: tehranLocalToUtc(2026, 10, 18, 100000),
      seq: 0,
      price: 100,
      volume: 1,
    },
  });

  const scoped = await buildCandles(prisma, {
    timeframe: "M1",
    dryRun: false,
    insCode: "637801642303121",
    ...dayBounds("2026-10-18", "2026-10-18"),
  });
  expect(scoped.buckets).toBe(1);
  expect(
    await prisma.candle.count({
      where: { timeframe: "M1", instrumentId: other.id },
    }),
  ).toBe(1);
});

describe("range filters emit only the bounds that are set", () => {
  const INS = "637801642303122";
  let id = 0;

  beforeAll(async () => {
    if (!prisma) return;
    const instrument = await prisma.instrument.create({
      data: { insCode: INS, symbol: "ضهرم7056", optionType: "CALL" },
      select: { id: true },
    });
    id = instrument.id;
    // Two minutes on 2026-10-17 and one on 2026-10-18 (Tehran wall clock).
    await prisma.tick.createMany({
      data: [
        {
          instrumentId: id,
          ts: tehranLocalToUtc(2026, 10, 17, 110000),
          seq: 0,
          price: 100,
          volume: 1,
        },
        {
          instrumentId: id,
          ts: tehranLocalToUtc(2026, 10, 17, 110100),
          seq: 0,
          price: 101,
          volume: 1,
        },
        {
          instrumentId: id,
          ts: tehranLocalToUtc(2026, 10, 18, 110000),
          seq: 0,
          price: 200,
          volume: 1,
        },
      ],
    });
  });

  it("honours a lower bound with no upper bound", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const summary = await buildCandles(prisma, {
      timeframe: "M1",
      dryRun: false,
      insCode: INS,
      from: dayBounds("2026-10-18", "2026-10-18").from,
    });
    expect(summary.buckets).toBe(1);
  });

  it("honours an upper bound with no lower bound", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const summary = await buildCandles(prisma, {
      timeframe: "M1",
      dryRun: false,
      insCode: INS,
      to: dayBounds("2026-10-17", "2026-10-17").to,
    });
    expect(summary.buckets).toBe(2);
  });

  it("scopes to a contract with no date bounds at all", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const summary = await buildCandles(prisma, {
      timeframe: "M1",
      dryRun: false,
      insCode: INS,
    });
    expect(summary.buckets).toBe(3);
    expect(
      await prisma.candle.count({
        where: { timeframe: "M1", instrumentId: id },
      }),
    ).toBe(3);
  });

  it("drives the bounded tick scan from Tick_ts_idx, not a seq scan", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const range = dayBounds("2026-10-17", "2026-10-17");
    // One connection so SET LOCAL applies to the EXPLAIN; with seq scans disabled a sargable
    // filter must use the index, while the old NULL-or form could not.
    const plan = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL enable_seqscan = off");
      const rows = await tx.$queryRaw<{ "QUERY PLAN": string }[]>(
        Prisma.sql`EXPLAIN SELECT 1 FROM "Tick" t WHERE ${tickFilter(range)}`,
      );
      return rows.map((row) => row["QUERY PLAN"]).join("\n");
    });
    expect(plan).toContain("Tick_ts_idx");
  });
});
