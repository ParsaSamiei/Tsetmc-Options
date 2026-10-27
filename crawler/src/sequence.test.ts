import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  type TestContext,
} from "vitest";
import type { PrismaClient } from "@prisma/client";
import { tehranLocalToUtc } from "@/lib/time";
import {
  decodeTickCursor,
  encodeTickCursor,
  type TickCursor,
} from "@/lib/queries/cursor";
import {
  lastPriceBefore,
  optionChain,
  pageStream,
  pageTicks,
  tickDayBounds,
} from "@/lib/queries/ticks";
import { listCandles } from "@/lib/queries/candles";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";

const EXPIRY = new Date("2026-12-19T00:00:00.000Z");
const DAY = new Date("2026-10-17T00:00:00.000Z");

let db: TestDatabase | null = null;
let prisma: PrismaClient | null = null;
let callId = 0;
let putId = 0;
let laterId = 0;
let underlyingId = 0;

const at = (hEven: number) => tehranLocalToUtc(2026, 10, 17, hEven);

beforeAll(async () => {
  if (!(await databaseAvailable())) return;
  db = await createTestDatabase();
  prisma = db.prisma;
  const underlying = await db.prisma.underlying.create({
    data: { insCode: "17914401175772326", symbol: "اهروم" },
    select: { id: true },
  });
  underlyingId = underlying.id;
  const created = await Promise.all(
    [
      {
        insCode: "1",
        symbol: "ضهرم7054",
        optionType: "CALL" as const,
        strike: 41000,
      },
      {
        insCode: "2",
        symbol: "ظهرم7054",
        optionType: "PUT" as const,
        strike: 41000,
      },
      {
        insCode: "3",
        symbol: "ضهرم7060",
        optionType: "CALL" as const,
        strike: 45000,
      },
      {
        insCode: "4",
        symbol: "ضهرم7061",
        optionType: "CALL" as const,
        strike: 41000,
      },
    ].map((row) =>
      db!.prisma.instrument.create({
        data: {
          ...row,
          underlyingId: underlying.id,
          expiry: EXPIRY,
        },
        select: { id: true },
      }),
    ),
  );
  callId = created[0].id;
  putId = created[1].id;
  laterId = created[3].id;

  await db.prisma.tick.createMany({
    data: [
      { instrumentId: callId, ts: at(100000), seq: 0, price: 100, volume: 1 },
      // same second, two trades: seq is what keeps them ordered and distinct
      { instrumentId: callId, ts: at(100300), seq: 0, price: 105, volume: 2 },
      { instrumentId: callId, ts: at(100300), seq: 1, price: 106, volume: 3 },
      { instrumentId: callId, ts: at(100500), seq: 0, price: 110, volume: 4 },
      { instrumentId: putId, ts: at(100200), seq: 0, price: 50, volume: 5 },
      { instrumentId: laterId, ts: at(100400), seq: 0, price: 70, volume: 1 },
    ],
  });
  // a contract of the same underlying that expires later must not join the chain
  await db.prisma.instrument.update({
    where: { id: laterId },
    data: { expiry: new Date("2027-01-16T00:00:00.000Z") },
  });
});

afterAll(async () => {
  await db?.close();
});

describe("tick cursors", () => {
  it("round-trips the whole primary key and rejects garbage", () => {
    const cursor: TickCursor = {
      ts: "2026-10-17T06:30:00.000Z",
      instrumentId: 12,
      seq: 3,
    };
    expect(decodeTickCursor(encodeTickCursor(cursor))).toEqual(cursor);
    expect(() => decodeTickCursor("not-a-cursor")).toThrow();
    expect(() =>
      decodeTickCursor(Buffer.from("x|1|2").toString("base64url")),
    ).toThrow();
  });
});

it("pages a day of ticks ascending, including same-second trades", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const bounds = tickDayBounds(DAY);
  const first = await pageTicks(prisma, {
    instrumentId: callId,
    ...bounds,
    limit: 2,
  });
  expect(first.rows.map((row) => row.price)).toEqual([100, 105]);
  expect(first.nextCursor).not.toBeNull();

  const second = await pageTicks(prisma, {
    instrumentId: callId,
    ...bounds,
    limit: 2,
    cursor: first.nextCursor,
  });
  expect(second.rows.map((row) => `${row.price}:${row.seq}`)).toEqual([
    "106:1",
    "110:0",
  ]);
  expect(second.nextCursor).toBeNull();
});

it("answers the price during a quiet gap with the last traded tick", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const quiet = await lastPriceBefore(prisma, {
    instrumentId: callId,
    at: at(100230),
  });
  expect(quiet).toMatchObject({ price: 100 });

  const beforeOpen = await lastPriceBefore(prisma, {
    instrumentId: callId,
    at: at(90000),
  });
  expect(beforeOpen).toBeNull();

  // inside a second that holds two trades, the higher seq is the later one
  const inside = await lastPriceBefore(prisma, {
    instrumentId: callId,
    at: at(100300),
  });
  expect(inside).toMatchObject({ price: 106, seq: 1 });
});

it("builds the chain as of a moment, keeping strikes that had not traded", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const chain = await optionChain(prisma, {
    underlyingId,
    expiry: EXPIRY,
    at: at(100400),
  });
  expect(
    chain.map(
      (row) => `${row.optionType}:${row.strike}:${row.price ?? "none"}`,
    ),
  ).toEqual(["CALL:41000:106", "PUT:41000:50", "CALL:45000:none"]);

  // earlier in the day the call had not traded yet, but the row is still there
  const early = await optionChain(prisma, {
    underlyingId,
    expiry: EXPIRY,
    at: at(100000),
  });
  expect(early.map((row) => row.price)).toEqual([100, null, null]);
});

it("merges every contract of an underlying into one stream", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const bounds = tickDayBounds(DAY);
  const all = await pageStream(prisma, { underlyingId, ...bounds, limit: 10 });
  // every contract of the underlying is in the stream, including the one that expires later:
  // ordering is time, then contract, then seq
  expect(all.rows.map((row) => `${row.instrumentId}@${row.price}`)).toEqual([
    `${callId}@100`,
    `${putId}@50`,
    `${callId}@105`,
    `${callId}@106`,
    `${laterId}@70`,
    `${callId}@110`,
  ]);
  expect(all.nextCursor).toBeNull();

  const first = await pageStream(prisma, { underlyingId, ...bounds, limit: 2 });
  const rest = await pageStream(prisma, {
    underlyingId,
    ...bounds,
    limit: 2,
    cursor: first.nextCursor,
  });
  expect(rest.rows.map((row) => row.price)).toEqual([105, 106]);
});

it("reads precomputed candles back in order for the chart", async ({
  skip,
}: TestContext) => {
  if (!prisma) return skip();
  const { buildCandles } = await import("./candles");
  await buildCandles(prisma, { timeframe: "M5", dryRun: false });
  const rows = await listCandles(prisma, {
    instrumentId: callId,
    timeframe: "M5",
    limit: 100,
  });
  expect(rows.map((row) => row.close)).toEqual([106, 110]);
  expect(rows[0].bucketStart.toISOString()).toBe("2026-10-17T06:30:00.000Z");
});
