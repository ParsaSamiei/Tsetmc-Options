import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
  type TestContext,
} from "vitest";
import type { PrismaClient } from "@prisma/client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { tehranLocalToUtc } from "@/lib/time";
import { emptyRejections } from "@/lib/clean";
import {
  ALL_JOB_KINDS,
  ensureControl,
  setBlocked,
  writePostProgress,
} from "@/lib/control";
import { encodeQualityNotes } from "@/lib/qualityNotes";
import { appendCrawlLog } from "@/lib/crawlLog";
import {
  adminUrl,
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";
import {
  getCandles,
  getChain,
  getCrawlCoverage,
  getDaily,
  getDays,
  getInstruments,
  getInstrument,
  getLastPrice,
  getQualityGaps,
  getQualityInstrument,
  getQualitySummary,
  getStream,
  getTicks,
  getUnderlyings,
  postCrawlControl,
  postCrawlEnqueue,
  getCrawlStatus,
} from "@/lib/handlers";
import { crawlStatus } from "@/lib/queries/crawlStatus";

const DAY = "2026-10-17";
const EXPIRY = new Date("2026-12-19T00:00:00.000Z");
const at = (hEven: number) => tehranLocalToUtc(2026, 10, 17, hEven);

let db: TestDatabase | null = null;
let prisma: PrismaClient | null = null;
let callId = 0;
let putId = 0;
let farId = 0;
const logDir = mkdtempSync(path.join(tmpdir(), "tsetmc-api-log-"));

const request = (search: string) =>
  new Request(`http://127.0.0.1:3000/api${search}`);

function post(body: unknown, origin = "http://127.0.0.1:3000") {
  return new Request("http://127.0.0.1:3000/api/crawl/control", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const postEnqueue = (body: unknown, origin = "http://127.0.0.1:3000") =>
  new Request("http://127.0.0.1:3000/api/crawl/enqueue", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeAll(async () => {
  if (!(await databaseAvailable())) return;
  process.env.DATABASE_URL = adminUrl();
  // PrismaClient pulls `.env` in at import time, and a developer's local CRAWL_SCHEDULE must not
  // decide what this file asserts.
  process.env.CRAWL_SCHEDULE = "22:00-07:00,13:00-18:00";
  db = await createTestDatabase();
  prisma = db.prisma;

  const underlying = await db.prisma.underlying.create({
    data: { insCode: "17914401175772326", symbol: "اهروم", name: "آهل" },
    select: { id: true },
  });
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
    ].map((row) =>
      db!.prisma.instrument.create({
        data: {
          ...row,
          underlyingId: underlying.id,
          expiry: EXPIRY,
          lastTradeDay: EXPIRY,
        },
        select: { id: true },
      }),
    ),
  );
  callId = created[0].id;
  putId = created[1].id;
  farId = created[2].id;

  await db.prisma.tick.createMany({
    data: [
      { instrumentId: callId, ts: at(100000), seq: 0, price: 100, volume: 1 },
      { instrumentId: callId, ts: at(100300), seq: 0, price: 105, volume: 2 },
      { instrumentId: callId, ts: at(100300), seq: 1, price: 106, volume: 3 },
      { instrumentId: putId, ts: at(100200), seq: 0, price: 50, volume: 4 },
    ],
  });
  await db.prisma.dailyBar.create({
    data: {
      instrumentId: callId,
      date: new Date(`${DAY}T00:00:00.000Z`),
      priceFirst: 100,
      priceLast: 106,
      priceClose: 106,
      priceHigh: 106,
      priceLow: 100,
      volume: 6n,
      tradeCount: 3,
    },
  });
  // The cleaner writes ticks and their quality row in one transaction, so a day with ticks
  // always has `ticksParsed` matching them; the MISSING_RAW legacy-note row belongs to a
  // contract that never traded (3), not to the put whose tick the chain/stream tests read.
  await db.prisma.qualityReport.createMany({
    data: [
      {
        instrumentId: callId,
        date: new Date(`${DAY}T00:00:00.000Z`),
        status: "OK",
        ticksParsed: 3,
        ticksRejected: 0,
        dailyTradeCount: 3,
        matchRatio: 1,
        notes: encodeQualityNotes({ notes: [], rejected: emptyRejections() }),
      },
      {
        instrumentId: putId,
        date: new Date(`${DAY}T00:00:00.000Z`),
        status: "OK",
        ticksParsed: 1,
        ticksRejected: 0,
        dailyTradeCount: 1,
        matchRatio: 1,
        notes: encodeQualityNotes({ notes: [], rejected: emptyRejections() }),
      },
      {
        instrumentId: farId,
        date: new Date(`${DAY}T00:00:00.000Z`),
        status: "MISSING_RAW",
        ticksParsed: 0,
        ticksRejected: 0,
        dailyTradeCount: 4,
        matchRatio: 0,
        notes: "raw file is missing",
      },
    ],
  });
  await db.prisma.candle.create({
    data: {
      instrumentId: callId,
      timeframe: "M5",
      bucketStart: new Date("2026-10-17T06:30:00.000Z"),
      open: 105,
      high: 106,
      low: 105,
      close: 106,
      volume: 5n,
      trades: 2,
    },
  });
  await db.prisma.crawlJob.createMany({
    data: [
      {
        key: `TICKS:1:${DAY}`,
        kind: "TICKS",
        insCode: "1",
        date: new Date(`${DAY}T00:00:00.000Z`),
        status: "PENDING",
      },
      {
        key: `TICKS:2:${DAY}`,
        kind: "TICKS",
        insCode: "2",
        date: new Date(`${DAY}T00:00:00.000Z`),
        status: "PENDING",
      },
      {
        key: `TICKS:3:${DAY}`,
        kind: "TICKS",
        insCode: "3",
        date: new Date(`${DAY}T00:00:00.000Z`),
        status: "FAILED",
        attempts: 6,
        httpStatus: 403,
        lastError: "HTTP 403",
        finishedAt: new Date("2026-10-17T05:00:00.000Z"),
      },
    ],
  });
  await ensureControl(db.prisma, ALL_JOB_KINDS);

  for (const line of [
    { key: "TICKS:1:20261017", at: "2026-10-17T05:00:00.000Z", bytes: 4000 },
    { key: "TICKS:2:20261017", at: "2026-10-17T05:01:00.000Z", bytes: 6000 },
  ]) {
    appendCrawlLog(logDir, {
      at: line.at,
      key: line.key,
      kind: "TICKS",
      outcome: "DONE",
      httpStatus: 200,
      bytes: line.bytes,
      durationMs: 200,
      attempt: 1,
    });
  }
});

afterAll(async () => {
  await db?.close();
});

describe("catalog endpoints", () => {
  it("lists underlyings with contract counts", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const response = await getUnderlyings(prisma);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
    const body = await response.json();
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({ symbol: "اهروم", contracts: 3 });
  });

  it("filters, paginates and counts instruments", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const body = await (
      await getInstruments(prisma, request("/instruments"))
    ).json();
    expect(body.total).toBe(3);
    expect(body.rows[0].symbol).toBe("ضهرم7054");

    const calls = await (
      await getInstruments(prisma, request("/instruments?type=CALL"))
    ).json();
    expect(calls.total).toBe(2);

    const expensive = await (
      await getInstruments(prisma, request("/instruments?strikeMin=45000"))
    ).json();
    expect(expensive.rows.map((row: { strike: number }) => row.strike)).toEqual(
      [45000],
    );

    const withTicks = await (
      await getInstruments(prisma, request("/instruments?hasTicks=true"))
    ).json();
    // the two contracts that traded, with their own tick totals; 3 has none
    expect(
      withTicks.rows.map(
        (row: { insCode: string; ticksTotal: number }) =>
          `${row.insCode}:${row.ticksTotal}`,
      ),
    ).toEqual(["1:3", "2:1"]);
    const withoutTicks = await (
      await getInstruments(prisma, request("/instruments?hasTicks=false"))
    ).json();
    expect(
      withoutTicks.rows.map((row: { insCode: string }) => row.insCode),
    ).toEqual(["3"]);

    const search = await (
      await getInstruments(prisma, request("/instruments?q=7060"))
    ).json();
    expect(search.total).toBe(1);
  });

  it("sorts by expiry both ways (unknown last) and filters expired vs active", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const p = prisma;
    // Baseline symbol order of the three seeded contracts, before the temporary ones exist.
    const base = await (
      await getInstruments(p, request("/instruments?pageSize=10"))
    ).json();
    const baseIds = base.rows.map((row: { insCode: string }) => row.insCode);
    expect(baseIds).toHaveLength(3);
    const underlying = await p.underlying.findFirstOrThrow({
      where: { symbol: "اهروم" },
      select: { id: true },
    });
    // Temporary contracts with expiries far in the past/future so the assertions do not depend
    // on the day the suite runs; one has no expiry at all.
    const made = await Promise.all(
      [
        { insCode: "901", expiry: new Date("2020-01-01T00:00:00.000Z") },
        { insCode: "902", expiry: new Date("2099-01-01T00:00:00.000Z") },
        { insCode: "903", expiry: null },
      ].map((row) =>
        p.instrument.create({
          data: {
            insCode: row.insCode,
            symbol: `ضهرم${row.insCode}`,
            optionType: "CALL",
            strike: 1000,
            underlyingId: underlying.id,
            expiry: row.expiry,
          },
          select: { id: true },
        }),
      ),
    );
    try {
      const asc = await (
        await getInstruments(
          p,
          request("/instruments?sort=expiryAsc&pageSize=10"),
        )
      ).json();
      // oldest expiry first, the shared-expiry trio keeps symbol order, unknown expiry last
      expect(asc.rows.map((row: { insCode: string }) => row.insCode)).toEqual([
        "901",
        ...baseIds,
        "902",
        "903",
      ]);

      const desc = await (
        await getInstruments(
          p,
          request("/instruments?sort=expiryDesc&pageSize=10"),
        )
      ).json();
      expect(desc.rows.map((row: { insCode: string }) => row.insCode)).toEqual([
        "902",
        ...baseIds,
        "901",
        "903",
      ]);

      const active = await (
        await getInstruments(
          p,
          request("/instruments?expiryState=active&pageSize=10"),
        )
      ).json();
      expect(
        active.rows.map((row: { insCode: string }) => row.insCode).sort(),
      ).toEqual([...baseIds, "902"].sort());

      const expired = await (
        await getInstruments(
          p,
          request("/instruments?expiryState=expired&pageSize=10"),
        )
      ).json();
      expect(
        expired.rows.map((row: { insCode: string }) => row.insCode),
      ).toEqual(["901"]);
    } finally {
      await p.instrument.deleteMany({
        where: { id: { in: made.map((row) => row.id) } },
      });
    }
  });

  it("looks an instrument up by insCode and 404s an unknown one", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const found = await getInstruments(
      prisma,
      request("/instruments?insCode=2"),
    );
    expect(found.status).toBe(200);
    expect((await found.json()).rows[0].symbol).toBe("ظهرم7054");
    expect(
      (await getInstruments(prisma, request("/instruments?insCode=nope")))
        .status,
    ).toBe(404);
  });

  it("rejects bad instrument params instead of reaching SQL", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    for (const search of [
      "/instruments?page=0",
      "/instruments?pageSize=500",
      "/instruments?pageSize=many",
      "/instruments?type=MIXED",
      "/instruments?expiryFrom=2026-13-99",
      "/instruments?strikeMin=abc",
      "/instruments?sort=bogus",
      "/instruments?expiryState=bogus",
    ]) {
      const response = await getInstruments(prisma, request(search));
      expect(response.status, search).toBe(400);
      expect((await response.json()).details.length).toBeGreaterThan(0);
    }
  });

  it("returns one instrument with its tick, daily and quality totals", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const detail = await (await getInstrument(prisma, String(callId))).json();
    expect(detail).toMatchObject({
      id: callId,
      insCode: "1",
      optionType: "CALL",
      tickDays: 1,
      ticksTotal: 3,
      dailyDays: 1,
      qualityDays: 1,
      underlyingSymbol: "اهروم",
    });
    expect((await getInstrument(prisma, "999999")).status).toBe(404);
    expect((await getInstrument(prisma, "abc")).status).toBe(400);
  });

  it("serves daily bars and the day picker", async ({ skip }: TestContext) => {
    if (!prisma) return skip();
    const daily = await (
      await getDaily(
        prisma,
        String(callId),
        request(`/instruments/${callId}/daily`),
      )
    ).json();
    expect(daily.rows).toHaveLength(1);
    // volume is bigint in Postgres and a safe number on the wire
    expect(daily.rows[0].volume).toBe(6);

    const outOfRange = await getDaily(
      prisma,
      String(callId),
      request(`/instruments/${callId}/daily?from=${DAY}&to=2026-10-01`),
    );
    expect(outOfRange.status).toBe(400);

    const days = await (await getDays(prisma, String(callId))).json();
    expect(days.rows).toEqual([{ date: DAY, ticks: 3, qualityStatus: "OK" }]);
  });
});

describe("tick endpoints", () => {
  it("requires a date, caps the limit and accepts only real cursors", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const noDate = await getTicks(
      prisma,
      String(callId),
      request(`/instruments/${callId}/ticks`),
    );
    expect(noDate.status).toBe(400);
    expect((await noDate.json()).details).toEqual([
      "date: required, YYYY-MM-DD",
    ]);

    const tooMany = await getTicks(
      prisma,
      String(callId),
      request(`/instruments/${callId}/ticks?date=${DAY}&limit=6000`),
    );
    expect(tooMany.status).toBe(400);

    const badCursor = await getTicks(
      prisma,
      String(callId),
      request(`/instruments/${callId}/ticks?date=${DAY}&cursor=%23%23%23`),
    );
    expect(badCursor.status).toBe(400);
    expect((await badCursor.json()).details).toEqual([
      "cursor: not a valid tick cursor",
    ]);

    const unknown = await getTicks(
      prisma,
      "424242",
      request("/instruments/424242/ticks?date=" + DAY),
    );
    expect(unknown.status).toBe(404);
  });

  it("pages one day of ticks with a cursor that continues exactly", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const first = await (
      await getTicks(
        prisma,
        String(callId),
        request(`/instruments/${callId}/ticks?date=${DAY}&limit=2`),
      )
    ).json();
    expect(first.rows.map((row: { price: number }) => row.price)).toEqual([
      100, 105,
    ]);
    expect(first.nextCursor).toBeTruthy();

    const second = await (
      await getTicks(
        prisma,
        String(callId),
        request(
          `/instruments/${callId}/ticks?date=${DAY}&limit=2&cursor=${first.nextCursor}`,
        ),
      )
    ).json();
    expect(
      second.rows.map(
        (row: { price: number; seq: number }) => `${row.price}:${row.seq}`,
      ),
    ).toEqual(["106:1"]);
    expect(second.nextCursor).toBeNull();
  });

  it("walks the same day backwards with order=desc, newest tick first", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const first = await (
      await getTicks(
        prisma,
        String(callId),
        request(`/instruments/${callId}/ticks?date=${DAY}&limit=2&order=desc`),
      )
    ).json();
    expect(first.order).toBe("desc");
    expect(
      first.rows.map(
        (row: { price: number; seq: number }) => `${row.price}:${row.seq}`,
      ),
    ).toEqual(["106:1", "105:0"]);
    expect(first.nextCursor).toBeTruthy();

    const second = await (
      await getTicks(
        prisma,
        String(callId),
        request(
          `/instruments/${callId}/ticks?date=${DAY}&limit=2&order=desc&cursor=${first.nextCursor}`,
        ),
      )
    ).json();
    expect(second.rows.map((row: { price: number }) => row.price)).toEqual([
      100,
    ]);
    expect(second.nextCursor).toBeNull();
  });

  it("answers the last traded premium at a moment, including across a gap", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const quiet = await (
      await getLastPrice(
        prisma,
        String(callId),
        request(
          `/instruments/${callId}/last-price?at=${at(100230).toISOString()}`,
        ),
      )
    ).json();
    expect(quiet).toMatchObject({ price: 100, seq: 0 });
    expect(quiet.note).toContain("not a bid/ask");

    const beforeOpen = await (
      await getLastPrice(
        prisma,
        String(callId),
        request(
          `/instruments/${callId}/last-price?at=${at(90000).toISOString()}`,
        ),
      )
    ).json();
    expect(beforeOpen.price).toBeNull();

    const noAt = await getLastPrice(
      prisma,
      String(callId),
      request(`/instruments/${callId}/last-price`),
    );
    expect(noAt.status).toBe(400);
  });

  it("merges the underlying's contracts into one time-ordered stream", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const all = await (
      await getStream(
        prisma,
        request(`/stream?underlying=اهروم&date=${DAY}&limit=10`),
      )
    ).json();
    expect(all.rows.map((row: { price: number }) => row.price)).toEqual([
      100, 50, 105, 106,
    ]);
    expect(all.nextCursor).toBeNull();

    const first = await (
      await getStream(
        prisma,
        request(`/stream?underlying=17914401175772326&date=${DAY}&limit=2`),
      )
    ).json();
    expect(first.rows.map((row: { price: number }) => row.price)).toEqual([
      100, 50,
    ]);

    const rest = await (
      await getStream(
        prisma,
        request(
          `/stream?underlying=اهروم&date=${DAY}&limit=2&cursor=${first.nextCursor}`,
        ),
      )
    ).json();
    expect(rest.rows.map((row: { price: number }) => row.price)).toEqual([
      105, 106,
    ]);

    expect(
      (await getStream(prisma, request("/stream?underlying=nope&date=" + DAY)))
        .status,
    ).toBe(404);
    expect(
      (
        await getStream(
          prisma,
          request(`/stream?underlying=اهروم&date=${DAY}&limit=9000`),
        )
      ).status,
    ).toBe(400);
  });
});

describe("chain and candles", () => {
  it("pairs call and put premiums per strike as of a moment", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const response = await getChain(
      prisma,
      request(
        `/chain?underlying=اهروم&expiry=2026-12-19&at=${at(100230).toISOString()}`,
      ),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.rows).toEqual([
      {
        strike: 41000,
        call: {
          instrumentId: callId,
          symbol: "ضهرم7054",
          insCode: "1",
          price: 100,
          ts: at(100000).toISOString(),
        },
        put: {
          instrumentId: putId,
          symbol: "ظهرم7054",
          insCode: "2",
          price: 50,
          ts: at(100200).toISOString(),
        },
      },
      {
        strike: 45000,
        call: {
          instrumentId: farId,
          symbol: "ضهرم7060",
          insCode: "3",
          price: null,
          ts: null,
        },
        put: null,
      },
    ]);

    for (const search of [
      "/chain",
      "/chain?underlying=اهروم",
      `/chain?underlying=اهروم&expiry=2026-13-45&at=${at(100230).toISOString()}`,
    ]) {
      expect((await getChain(prisma, request(search))).status, search).toBe(
        400,
      );
    }
    expect(
      (
        await getChain(
          prisma,
          request(
            `/chain?underlying=nope&expiry=2026-12-19&at=${at(100230).toISOString()}`,
          ),
        )
      ).status,
    ).toBe(404);
  });

  it("reads precomputed candles and refuses an unknown timeframe", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const m5 = await (
      await getCandles(
        prisma,
        String(callId),
        request(`/instruments/${callId}/candles?tf=M5`),
      )
    ).json();
    expect(m5.rows).toHaveLength(1);
    expect(m5.rows[0]).toMatchObject({
      open: 105,
      close: 106,
      volume: 5,
      trades: 2,
    });
    expect(m5.rows[0].bucketStart).toBe("2026-10-17T06:30:00.000Z");

    const empty = await (
      await getCandles(
        prisma,
        String(callId),
        request(`/instruments/${callId}/candles?tf=M1`),
      )
    ).json();
    expect(empty.rows).toEqual([]);

    expect(
      (
        await getCandles(
          prisma,
          String(callId),
          request(`/instruments/${callId}/candles`),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await getCandles(
          prisma,
          String(callId),
          request(`/instruments/${callId}/candles?tf=M30`),
        )
      ).status,
    ).toBe(400);
  });
});

describe("quality endpoints", () => {
  it("summarizes coverage with the course checks", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const body = await (await getQualitySummary(prisma)).json();
    expect(body.statusDays).toMatchObject({ OK: 2, MISSING_RAW: 1 });
    expect(body.reportRows).toBe(3);
    expect(body.daysWithTicks).toBe(2);
    expect(body.ticksTotal).toBe(4);
    expect(body.checks.allUnderlyingsRepresented).toBe(true);
    const year = body.coverageByJalaliYear.find(
      (row: { jalaliYear: number }) => row.jalaliYear === 1405,
    );
    expect(year).toBeTruthy();
    expect(year.tradedContractDays).toBeGreaterThanOrEqual(1);
    expect(year.crawledContractDays).toBeLessThanOrEqual(
      year.tradedContractDays,
    );
  });

  it("returns per-day quality rows with the rejection breakdown decoded", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const body = await (
      await getQualityInstrument(
        prisma,
        String(callId),
        request(`/quality/instruments/${callId}`),
      )
    ).json();
    expect(body.rows).toEqual([
      {
        date: DAY,
        status: "OK",
        ticksParsed: 3,
        ticksRejected: 0,
        dailyTradeCount: 3,
        matchRatio: 1,
        rejected: emptyRejections(),
        notes: [],
      },
    ]);

    const legacy = await (
      await getQualityInstrument(
        prisma,
        String(farId),
        request(`/quality/instruments/${farId}`),
      )
    ).json();
    expect(legacy.rows[0].notes).toEqual(["raw file is missing"]);

    expect(
      (
        await getQualityInstrument(
          prisma,
          String(callId),
          request(`/quality/instruments/${callId}?from=nope`),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await getQualityInstrument(
          prisma,
          "424242",
          request("/quality/instruments/424242"),
        )
      ).status,
    ).toBe(404);
  });

  it("lists gaps worst first and filters by status", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const all = await (
      await getQualityGaps(prisma, request("/quality/gaps"))
    ).json();
    expect(all.total).toBe(3);
    expect(all.rows.map((row: { status: string }) => row.status)).toEqual([
      "MISSING_RAW",
      "OK",
      "OK",
    ]);

    const onlyMissing = await (
      await getQualityGaps(prisma, request("/quality/gaps?status=MISSING_RAW"))
    ).json();
    expect(onlyMissing.rows).toHaveLength(1);
    expect(onlyMissing.rows[0].insCode).toBe("3");

    expect(
      (await getQualityGaps(prisma, request("/quality/gaps?status=BROKEN")))
        .status,
    ).toBe(400);
  });
});

describe("crawl endpoints", () => {
  it("reports state, queue, rate, schedule, disk and failures without caching them", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const response = await getCrawlStatus(
      prisma,
      new Date("2026-10-17T12:00:00.000Z"),
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.control).toMatchObject({
      desiredState: "PAUSED",
      workerAlive: false,
      blocked: false,
    });
    expect(body.pending).toBe(2);
    expect(body.queue).toEqual(
      expect.arrayContaining([
        { kind: "TICKS", status: "PENDING", count: 2 },
        { kind: "TICKS", status: "FAILED", count: 1 },
      ]),
    );
    expect(body.recentFailures).toEqual([
      {
        key: "TICKS:3:2026-10-17",
        kind: "TICKS",
        httpStatus: 403,
        lastError: "HTTP 403",
        attempts: 6,
        finishedAt: "2026-10-17T05:00:00.000Z",
      },
    ]);
    expect(body.schedule.windows).toEqual(["22:00-07:00", "13:00-18:00"]);
    expect(body.disk.freeGb).toBeGreaterThan(0);
    expect(body.guard.tehranMarketHours).toBe(false);
    expect(typeof body.guard.tehranNow).toBe("string");
  });

  it("exposes the worker's post-processing pace and ETA from the control row", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    await writePostProgress(prisma, {
      startedAt: "2026-10-17T05:00:00.000Z",
      stage: "candles",
      clean: { done: 4, total: 4, ms: 8_000 },
      candles: { done: 2, total: 8, ms: 20_000 },
      updatedAt: "2026-10-17T05:05:00.000Z",
    });
    const status = await crawlStatus(
      prisma,
      new Date("2026-10-17T05:05:00.000Z"),
    );
    expect(status.control?.postProgress).toMatchObject({
      stage: "candles",
      clean: { done: 4, total: 4 },
      candles: { done: 2, total: 8 },
    });
    // clean is complete (0 s); candles has 6 of 8 steps left at 10 s/step → 60 s; total 60 s
    expect(status.control?.postProgress?.eta).toEqual({
      clean: 0,
      candles: 60,
      total: 60,
    });

    // a malformed column reads as "no progress", never a crash
    await prisma.crawlControl.update({
      where: { id: 1 },
      data: { postProgress: { nonsense: true } },
    });
    expect((await crawlStatus(prisma)).control?.postProgress).toBeNull();

    await writePostProgress(prisma, null);
    expect((await crawlStatus(prisma)).control?.postProgress).toBeNull();
  });

  it("reports per-kind fetch progress and an observed-rate ETA from queue + log", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const status = await crawlStatus(
      prisma,
      new Date("2026-10-17T05:10:00.000Z"),
      { logDir, rawDir: logDir },
    );
    const progress = status.crawlProgress;
    expect(progress).not.toBeNull();
    // two tick DONEs a minute apart in the fixture log → 2/min; two tick jobs still pending
    expect(progress!.windowMinutes).toBe(1);
    const ticks = progress!.kinds.find((row) => row.kind === "TICKS")!;
    expect(ticks).toMatchObject({
      done: 0,
      remaining: 2,
      total: 2,
      ratePerMinute: 2,
      etaSec: 60,
    });
    // nothing ever planned for discover: complete, contributes 0
    const discover = progress!.kinds.find(
      (row) => row.kind === "DISCOVER_DAY",
    )!;
    expect(discover.total).toBe(0);
    expect(discover.etaSec).toBe(0);
    // only ticks has work left and it is measured, so overall equals its ETA
    expect(progress!.etaSec).toBe(60);
    // every fixture job is for the same day, so the span collapses to that day
    expect(progress!.dateFrom).toBe(DAY);
    expect(progress!.dateTo).toBe(DAY);
  });

  it("measures request rate and last request from the log tail", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const status = await crawlStatus(
      prisma,
      new Date("2026-10-17T05:10:00.000Z"),
      { logDir, rawDir: logDir },
    );
    expect(status.rate.windowSize).toBe(2);
    expect(status.rate.avgBytesPerResponse).toBe(5000);
    expect(status.rate.requestsPerMinute).toBe(0.2);
    expect(status.rate.lastRequestAt).toBe("2026-10-17T05:01:00.000Z");
    // two requests in ten observed minutes: 0.2/min, so two pending jobs need ~0.2 h
    expect(status.rate.etaHours).toBe(0.2);
  });

  it("counts crawled, cleaned and still-queued contract-days per day", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    await prisma.rawFile.createMany({
      data: ["1", "2"].map((insCode) => ({
        insCode,
        path: `ticks/${insCode}/20261017.gz`,
        kind: "TICKS" as const,
        date: new Date(`${DAY}T00:00:00.000Z`),
        bytes: 100,
        sha256: "a".repeat(64),
        httpStatus: 200,
      })),
    });

    const response = await getCrawlCoverage(
      prisma,
      request("/crawl/coverage?days=30"),
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.window).toEqual({ from: DAY, to: DAY, limit: 30 });
    expect(body.earliestDay).toBe(DAY);
    expect(body.latestDay).toBe(DAY);
    // one contract traded that day, two raw files, two reports the cleaner wrote, two jobs waiting
    expect(body.days).toEqual([
      { day: DAY, expected: 1, raw: 2, cleaned: 2, pending: 2 },
    ]);
    expect(body.totals).toMatchObject({
      tradedDays: 1,
      crawledDays: 1,
      rawFiles: 2,
      contractDaysExpected: 1,
      contractDaysMissing: 0,
      pendingJobs: 2,
    });
  });

  it("takes a Gregorian range for the coverage calendar", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const response = await getCrawlCoverage(
      prisma,
      request("/crawl/coverage?from=2026-10-16&to=2026-10-18"),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.window).toEqual({ from: DAY, to: DAY, limit: null });
    expect(body.days).toEqual([
      { day: DAY, expected: 1, raw: 2, cleaned: 2, pending: 2 },
    ]);

    const reversed = await getCrawlCoverage(
      prisma,
      request("/crawl/coverage?from=2026-10-18&to=2026-10-16"),
    );
    expect(reversed.status).toBe(400);
    const half = await getCrawlCoverage(
      prisma,
      request("/crawl/coverage?from=2026-10-16"),
    );
    expect(half.status).toBe(400);
  });

  it("starts and pauses through the control row only", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const started = await postCrawlControl(prisma, post({ action: "start" }));
    expect(started.status).toBe(200);
    expect((await started.json()).desiredState).toBe("RUNNING");
    expect(
      (await (await postCrawlControl(prisma, post({ action: "start" }))).json())
        .desiredState,
    ).toBe("RUNNING");

    const paused = await postCrawlControl(prisma, post({ action: "pause" }));
    expect((await paused.json()).desiredState).toBe("PAUSED");
  });

  it("refuses to start a blocked crawler and clears the block only with confirm", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    await setBlocked(prisma, "HTTP 429 from TICKS:1:20261017");

    const conflictResponse = await postCrawlControl(
      prisma,
      post({ action: "start" }),
    );
    expect(conflictResponse.status).toBe(409);
    expect((await conflictResponse.json()).error).toContain(
      "Clear the block first",
    );

    const unconfirmed = await postCrawlControl(
      prisma,
      post({ action: "clear-block" }),
    );
    expect(unconfirmed.status).toBe(400);
    expect((await unconfirmed.json()).details).toEqual([
      "confirm: clearing a block requires confirm=true",
    ]);

    const cleared = await postCrawlControl(
      prisma,
      post({ action: "clear-block", confirm: true }),
    );
    expect(cleared.status).toBe(200);
    expect(await cleared.json()).toMatchObject({
      blocked: false,
      blockedReason: null,
    });

    expect(
      (await postCrawlControl(prisma, post({ action: "start" }))).status,
    ).toBe(200);
  });

  it("rejects a foreign origin, a bad body and a non-JSON body", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const foreign = await postCrawlControl(
      prisma,
      post({ action: "pause" }, "http://evil.example"),
    );
    expect(foreign.status).toBe(403);

    expect(
      (await postCrawlControl(prisma, post({ action: "resume" }))).status,
    ).toBe(400);
    expect((await postCrawlControl(prisma, post({}))).status).toBe(400);
    expect((await postCrawlControl(prisma, post("not json"))).status).toBe(400);
  });

  it("prices a range without writing, then queues the same count on confirm", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    await prisma.crawlJob.deleteMany({});
    const body = {
      kinds: ["DISCOVER_DAY", "DAILY_HISTORY", "TICKS"],
      from: DAY,
      to: DAY,
    };

    const priced = await postCrawlEnqueue(prisma, postEnqueue(body));
    expect(priced.status).toBe(200);
    const preview = await priced.json();
    expect(preview.preview).toBe(true);
    // one session day, three registered option contracts, one daily bar with trades
    expect(preview.counts).toEqual({
      DISCOVER_DAY: 1,
      DAILY_HISTORY: 3,
      TICKS: 1,
    });
    expect(preview.total).toBe(5);
    expect(await prisma.crawlJob.count()).toBe(0);

    const written = await postCrawlEnqueue(
      prisma,
      postEnqueue({ ...body, confirm: true }),
    );
    expect((await written.json()).preview).toBe(false);
    expect(await prisma.crawlJob.count()).toBe(5);
    expect(
      await prisma.crawlJob.count({
        where: { key: `TICKS:1:${DAY.replaceAll("-", "")}` },
      }),
    ).toBe(1);

    // job keys match the CLI, so a re-run is a no-op instead of a duplicate queue
    await postCrawlEnqueue(prisma, postEnqueue({ ...body, confirm: true }));
    expect(await prisma.crawlJob.count()).toBe(5);
  });

  it("prices a covered range by what it would still add, not by what it covers", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    await prisma.crawlJob.deleteMany({});
    const body = { kinds: ["TICKS", "DAILY_HISTORY"], from: DAY, to: DAY };
    await postCrawlEnqueue(prisma, postEnqueue({ ...body, confirm: true }));
    await prisma.crawlJob.updateMany({ data: { status: "DONE" } });

    const priced = await postCrawlEnqueue(prisma, postEnqueue(body));
    const preview = await priced.json();
    // a finished tick job keeps its key, so this range has nothing left to add
    expect(preview.counts.TICKS).toBe(0);
    // daily history is the exception: a finished job is queued again to pick up newer days
    expect(preview.counts.DAILY_HISTORY).toBe(3);
    expect(preview.total).toBe(3);
  });

  it("queues the N newest traded days when asked for days instead of a range", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    await prisma.crawlJob.deleteMany({});
    const response = await postCrawlEnqueue(
      prisma,
      postEnqueue({ kinds: ["TICKS"], days: 1 }),
    );
    expect(response.status).toBe(200);
    const preview = await response.json();
    // the page shows the resolved days, so they come back as YYYY-MM-DD, not the queue's YYYYMMDD
    expect(preview.range).toEqual({ from: DAY, to: DAY });
    expect(preview.counts.TICKS).toBe(1);
    expect(preview.preview).toBe(true);
  });

  it("re-queues finished daily-history jobs so a later range can add new days", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    await prisma.crawlJob.deleteMany({});
    const body = {
      kinds: ["DAILY_HISTORY"],
      from: DAY,
      to: DAY,
      confirm: true,
    };
    await postCrawlEnqueue(prisma, postEnqueue(body));
    expect(
      await prisma.crawlJob.count({ where: { kind: "DAILY_HISTORY" } }),
    ).toBe(3);

    // the crawl finished yesterday; asking for the range again must refresh, not no-op
    await prisma.crawlJob.updateMany({
      where: { kind: "DAILY_HISTORY" },
      data: { status: "DONE" },
    });
    const again = await postCrawlEnqueue(prisma, postEnqueue(body));
    expect((await again.json()).refreshed).toBe(3);
    expect(
      await prisma.crawlJob.count({
        where: { kind: "DAILY_HISTORY", status: "PENDING" },
      }),
    ).toBe(3);
  });

  it("rejects a reversed range, an unknown kind and a foreign origin", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const reversed = await postCrawlEnqueue(
      prisma,
      postEnqueue({ kinds: ["TICKS"], from: DAY, to: "2026-10-01" }),
    );
    expect(reversed.status).toBe(400);
    // The crawl page prints this line verbatim, so it must be Persian (docs/12).
    expect((await reversed.json()).details[0]).toBe(
      "تا تاریخ نباید پیش از از تاریخ باشد",
    );
    expect(
      (
        await postCrawlEnqueue(
          prisma,
          postEnqueue({ kinds: ["INSTRUMENT_INFO"], from: DAY }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await postCrawlEnqueue(prisma, postEnqueue({ kinds: [], from: DAY })))
        .status,
    ).toBe(400);
    expect(
      (await postCrawlEnqueue(prisma, postEnqueue("not json"))).status,
    ).toBe(400);
    expect(
      (
        await postCrawlEnqueue(
          prisma,
          postEnqueue({ kinds: ["TICKS"], from: DAY }, "http://evil.example"),
        )
      ).status,
    ).toBe(403);
  });

  it("returns a generic 500 instead of leaking a database error", async ({
    skip,
  }: TestContext) => {
    if (!prisma) return skip();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = {
      $queryRaw: () =>
        Promise.reject(new Error("connection refused at /* sql */")),
      instrument: { findUnique: () => Promise.reject(new Error("boom")) },
      crawlControl: { findUnique: () => Promise.reject(new Error("boom")) },
    } as unknown as PrismaClient;
    const response = await getUnderlyings(broken);
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(text).not.toContain("connection refused");
    expect(text).not.toContain("sql");
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});
