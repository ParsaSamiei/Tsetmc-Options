import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, type TestContext } from "vitest";
import { Pool } from "pg";
import { formatYyyymmdd, yyyymmddToUtcDate } from "@/lib/dates";
import { decodeQualityNotes } from "@/lib/qualityNotes";
import { cleanTicks, reportMissingRaw } from "./clean";
import { ticksRelative, writeGzipAtomic } from "./rawStore";
import {
  collectQuality,
  qualityGapCsv,
  qualityMarkdown,
} from "@/lib/queries/quality";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";

const ZHAROM = { insCode: "637801642303120", symbol: "ضهرم7054" };
const AHROM = { insCode: "17914401175772326", symbol: "اهروم" };
const DAY = "20261017";

let db: TestDatabase | null = null;
let pool: Pool | null = null;
let rawRoot = "";

const fixture = (name: string) =>
  readFileSync(path.join(process.cwd(), "fixtures/raw", name), "utf8");

beforeAll(async () => {
  if (await databaseAvailable()) {
    db = await createTestDatabase();
    pool = new Pool({ connectionString: db.url, max: 2 });
    rawRoot = mkdtempSync(path.join(tmpdir(), "tsetmc-clean-"));
  }
});

afterAll(async () => {
  await pool?.end();
  await db?.close();
  if (rawRoot) rmSync(rawRoot, { recursive: true, force: true });
});

/** Seed one instrument plus the raw file the cleaner will read, mirroring what `crawl` leaves behind. */
async function seed(
  instrument: { insCode: string; symbol: string },
  body: string,
  opts: { dailyTradeCount?: number | null; date?: string } = {},
): Promise<number> {
  if (!db) throw new Error("no test database");
  const date = opts.date ?? DAY;
  const stored = writeGzipAtomic(
    rawRoot,
    ticksRelative(instrument.insCode, date),
    Buffer.from(body),
  );
  const row = await db.prisma.instrument.upsert({
    where: { insCode: instrument.insCode },
    create: {
      insCode: instrument.insCode,
      symbol: instrument.symbol,
      optionType: "CALL",
      strike: 100,
      expiry: yyyymmddToUtcDate("20261219"),
    },
    update: {},
    select: { id: true },
  });
  await db.prisma.rawFile.upsert({
    where: {
      kind_insCode_date: {
        kind: "TICKS",
        insCode: instrument.insCode,
        date: yyyymmddToUtcDate(date),
      },
    },
    create: {
      kind: "TICKS",
      insCode: instrument.insCode,
      date: yyyymmddToUtcDate(date),
      path: stored.relativePath,
      bytes: stored.bytes,
      sha256: stored.sha256,
      httpStatus: 200,
    },
    update: { path: stored.relativePath, sha256: stored.sha256 },
  });
  if (opts.dailyTradeCount !== undefined && opts.dailyTradeCount !== null) {
    await db.prisma.dailyBar.upsert({
      where: {
        instrumentId_date: {
          instrumentId: row.id,
          date: yyyymmddToUtcDate(date),
        },
      },
      create: {
        instrumentId: row.id,
        date: yyyymmddToUtcDate(date),
        tradeCount: opts.dailyTradeCount,
        priceLast: 90,
      },
      update: { tradeCount: opts.dailyTradeCount },
    });
  }
  return row.id;
}

function clean(opts: Partial<Parameters<typeof cleanTicks>[0]> = {}) {
  if (!db || !pool) throw new Error("no test database");
  return cleanTicks({
    prisma: db.prisma,
    pool,
    rawRoot,
    dryRun: false,
    ...opts,
  });
}

it("cleans a real fixture into Tick rows and an OK quality row", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const id = await seed(ZHAROM, fixture("ticks-zharom-20261017.json"), {
    dailyTradeCount: 3,
  });

  const summary = await clean({ insCode: ZHAROM.insCode });
  expect(summary).toMatchObject({
    filesRead: 1,
    ticksWritten: 3,
    ticksRejected: 0,
  });
  expect(summary.byStatus.OK).toBe(1);

  const ticks = await db.prisma.tick.findMany({
    where: { instrumentId: id },
    orderBy: [{ ts: "asc" }, { seq: "asc" }],
  });
  expect(ticks).toHaveLength(3);
  expect(ticks.map((tick) => tick.tranNo)).toEqual([1, 2, 3]);
  // seq only separates trades that share the same second; this day has three distinct seconds
  expect(ticks.map((tick) => tick.seq)).toEqual([0, 0, 0]);
  // stored as UTC: Tehran 11:33:15 minus the fixed 3h30 offset
  expect(ticks.map((t) => t.ts.toISOString())).toEqual([
    "2026-10-17T08:03:15.000Z",
    "2026-10-17T08:34:18.000Z",
    "2026-10-17T08:34:26.000Z",
  ]);
  expect(ticks.map((t) => t.price)).toEqual([41100, 41100, 41000]);

  const report = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: { instrumentId: id, date: yyyymmddToUtcDate(DAY) },
    },
  });
  expect(report).toMatchObject({
    status: "OK",
    ticksParsed: 3,
    dailyTradeCount: 3,
  });
  expect(report?.matchRatio).toBeCloseTo(1, 6);
});

it("is re-runnable: cleaning the same day twice leaves one copy of the rows", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const id = await seed(AHROM, fixture("ticks-ahrom-20261017.json"), {
    dailyTradeCount: 275,
  });

  await clean({ insCode: AHROM.insCode });
  const again = await clean({ insCode: AHROM.insCode });
  expect(again.ticksWritten).toBe(275);
  expect(await db.prisma.tick.count({ where: { instrumentId: id } })).toBe(275);
  expect(
    await db.prisma.qualityReport.count({ where: { instrumentId: id } }),
  ).toBe(1);

  const ticks = await db.prisma.tick.findMany({ where: { instrumentId: id } });
  // the high-volume day has same-second trades; seq keeps every row unique under the PK
  expect(new Set(ticks.map((t) => `${t.ts.toISOString()}:${t.seq}`)).size).toBe(
    275,
  );
  expect(Math.max(...ticks.map((t) => t.seq))).toBeGreaterThan(0);
});

it("flags MISMATCH against the daily trade count and keeps the rejection reasons", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const id = await seed(AHROM, fixture("ticks-ahrom-20261017.json"), {
    dailyTradeCount: 300,
  });

  await clean({ insCode: AHROM.insCode });
  const report = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: { instrumentId: id, date: yyyymmddToUtcDate(DAY) },
    },
  });
  expect(report?.status).toBe("MISMATCH");
  expect(report?.matchRatio).toBeCloseTo(275 / 300, 6);

  const badDay = JSON.stringify({
    tradeHistory: [
      {
        insCode: Number(AHROM.insCode),
        hEven: 100000,
        pTran: -5,
        qTitTran: 10,
        nTran: 1,
        canceled: 0,
      },
      {
        insCode: Number(AHROM.insCode),
        hEven: 100001,
        pTran: 90,
        qTitTran: 0,
        nTran: 2,
        canceled: 0,
      },
    ],
  });
  const id2 = await seed(
    { insCode: "7745894403636165", symbol: "ثهارم7054" },
    badDay,
    { dailyTradeCount: 0 },
  );
  await clean({ insCode: "7745894403636165" });
  const rejectedReport = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: { instrumentId: id2, date: yyyymmddToUtcDate(DAY) },
    },
  });
  const notes = decodeQualityNotes(rejectedReport?.notes ?? null);
  expect(notes.rejected).toMatchObject({ bad_price: 1, bad_volume: 1 });
  expect(rejectedReport?.status).toBe("OK");
  expect(rejectedReport?.ticksRejected).toBe(2);
});

it("records PARSE_ERROR without losing the raw file, and NO_DAILY without guessing", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const broken = await seed(
    { insCode: "3601271742898640", symbol: "ملاط7054" },
    "{ this is not json",
    { dailyTradeCount: 4, date: "20261013" },
  );
  const noDaily = await seed(
    { insCode: "637801642303121", symbol: "ضهرم7055" },
    fixture("ticks-zharom-20261017.json"),
    { dailyTradeCount: null, date: "20261016" },
  );

  const summary = await clean();
  expect(summary.byStatus.PARSE_ERROR).toBe(1);
  expect(summary.byStatus.NO_DAILY).toBe(1);

  expect(await db.prisma.tick.count({ where: { instrumentId: broken } })).toBe(
    0,
  );
  const brokenReport = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: {
        instrumentId: broken,
        date: yyyymmddToUtcDate("20261013"),
      },
    },
  });
  expect(brokenReport?.status).toBe("PARSE_ERROR");
  expect(decodeQualityNotes(brokenReport?.notes ?? null).notes[0]).toBeTruthy();

  // raw kept: the cleaner reports the failure, it never deletes the evidence
  expect(
    await db.prisma.rawFile.count({ where: { insCode: "3601271742898640" } }),
  ).toBe(1);

  const noDailyReport = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: {
        instrumentId: noDaily,
        date: yyyymmddToUtcDate("20261016"),
      },
    },
  });
  expect(noDailyReport?.status).toBe("NO_DAILY");
  expect(await db.prisma.tick.count({ where: { instrumentId: noDaily } })).toBe(
    3,
  );
});

it("--dry-run reports what it would write and touches nothing", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  await seed(ZHAROM, fixture("ticks-zharom-20261017.json"), {
    dailyTradeCount: 3,
  });

  const summary = await clean({ insCode: ZHAROM.insCode, dryRun: true });
  expect(summary.ticksWritten).toBe(3);
  expect(await db.prisma.tick.count()).toBe(0);
  expect(await db.prisma.qualityReport.count()).toBe(0);
});

it("MISSING_RAW covers traded days that have no raw file at all", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const id = await seed(ZHAROM, fixture("ticks-zharom-20261017.json"), {
    dailyTradeCount: 3,
  });
  await db.prisma.dailyBar.create({
    data: {
      instrumentId: id,
      date: yyyymmddToUtcDate("20261013"),
      tradeCount: 11,
    },
  });

  const written = await reportMissingRaw(db.prisma, {});
  expect(written).toBe(1);
  const gap = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: {
        instrumentId: id,
        date: yyyymmddToUtcDate("20261013"),
      },
    },
  });
  expect(gap?.status).toBe("MISSING_RAW");
  expect(gap?.dailyTradeCount).toBe(11);
  // no ticks means nothing to compare: NULL, not a fake 0% match that would sink the excellent ratio
  expect(gap?.matchRatio).toBeNull();

  // re-running is idempotent: the same row is updated, not duplicated
  expect(await reportMissingRaw(db.prisma, {})).toBe(1);
  expect(
    await db.prisma.qualityReport.count({ where: { status: "MISSING_RAW" } }),
  ).toBe(1);
});

it("treats an error-page raw as missing, but a failed re-fetch keeps the last good report", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  // A day whose only raw is a 502 HTML page: no tick payload ever arrived for it.
  const failedId = await seed(ZHAROM, "<html>502 Bad Gateway</html>", {
    dailyTradeCount: 5,
  });
  await db.prisma.rawFile.update({
    where: {
      kind_insCode_date: {
        kind: "TICKS",
        insCode: ZHAROM.insCode,
        date: yyyymmddToUtcDate(DAY),
      },
    },
    data: { httpStatus: 502 },
  });
  // A day cleaned successfully once, whose later re-fetch stored a 502 page over the raw.
  const goodId = await seed(AHROM, fixture("ticks-ahrom-20261017.json"), {
    dailyTradeCount: 275,
  });
  await clean({ insCode: AHROM.insCode });
  await db.prisma.rawFile.update({
    where: {
      kind_insCode_date: {
        kind: "TICKS",
        insCode: AHROM.insCode,
        date: yyyymmddToUtcDate(DAY),
      },
    },
    data: { httpStatus: 502 },
  });

  await reportMissingRaw(db.prisma, {});

  const failed = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: {
        instrumentId: failedId,
        date: yyyymmddToUtcDate(DAY),
      },
    },
  });
  expect(failed?.status).toBe("MISSING_RAW");
  const good = await db.prisma.qualityReport.findUnique({
    where: {
      instrumentId_date: { instrumentId: goodId, date: yyyymmddToUtcDate(DAY) },
    },
  });
  expect(good?.status).toBe("OK");
  expect(good?.ticksParsed).toBe(275);
});

it("aggregates coverage, rejected reasons and gaps for the quality page and exports", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const underlying = await db.prisma.underlying.create({
    data: { insCode: AHROM.insCode, symbol: "اهروم", name: "صندوق" },
  });
  const tradedId = await seed(AHROM, fixture("ticks-ahrom-20261017.json"), {
    dailyTradeCount: 275,
  });
  await db.prisma.instrument.update({
    where: { id: tradedId },
    data: { underlyingId: underlying.id },
  });
  await clean({ insCode: AHROM.insCode });
  await db.prisma.dailyBar.create({
    data: {
      instrumentId: tradedId,
      date: yyyymmddToUtcDate("20261013"),
      tradeCount: 9,
    },
  });
  await reportMissingRaw(db.prisma, {});

  const metrics = await collectQuality(db.prisma, { gapLimit: 10 });
  expect(metrics.tradingDays).toBe(2);
  expect(metrics.tradingDaysWithRaw).toBe(1);
  expect(metrics.dayCoverageRatio).toBeCloseTo(0.5, 6);
  expect(metrics.ticksTotal).toBe(275);
  expect(metrics.statusDays).toMatchObject({ OK: 1, MISSING_RAW: 1 });
  expect(metrics.underlyingsRepresented).toBe(1);
  expect(metrics.coverageByJalaliYear[0]).toMatchObject({
    jalaliYear: 1405,
    tradedContractDays: 2,
    crawledContractDays: 1,
  });
  expect(metrics.checks.allUnderlyingsRepresented).toBe(true);
  expect(metrics.checks.dayCoverageAtLeast98).toBe(false);
  expect(metrics.gapTotal).toBe(1);
  expect(metrics.gaps[0]).toMatchObject({
    status: "MISSING_RAW",
    date: "2026-10-13",
  });

  const markdown = qualityMarkdown(metrics);
  expect(markdown).toContain("## Crawl coverage by year");
  expect(markdown).toContain("| 1405 | 2 | 1 | 50.00% |");
  expect(markdown).toContain("## Known gaps");
  expect(markdown).toContain("اهروم");
  const csv = qualityGapCsv(metrics);
  expect(csv.split("\n")[0]).toContain("dailyTradeCount");
  expect(csv).toContain("MISSING_RAW");
});

it("matches the sha256 the crawler stores, so a corrupt file is detectable", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const body = fixture("ticks-zharom-20261017.json");
  const id = await seed(ZHAROM, body, { dailyTradeCount: 3 });
  const row = await db.prisma.rawFile.findFirstOrThrow({
    where: { insCode: ZHAROM.insCode },
  });
  expect(row.sha256).toBe(createHash("sha256").update(body).digest("hex"));
  expect(row.path).toBe(`${ticksRelative(ZHAROM.insCode, DAY).join("/")}`);
  expect(formatYyyymmdd(row.date ?? new Date())).toBe(DAY);
  expect(await db.prisma.tick.count({ where: { instrumentId: id } })).toBe(0);
});
