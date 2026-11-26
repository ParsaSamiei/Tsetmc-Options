import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, type TestContext } from "vitest";
import { Pool } from "pg";
import { yyyymmddToUtcDate } from "@/lib/dates";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";
import { ticksRelative, writeGzipAtomic } from "./rawStore";
import { findUncleanedTickDays, postProcessDays } from "./pipeline";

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
    rawRoot = mkdtempSync(path.join(tmpdir(), "tsetmc-pipeline-"));
  }
});

afterAll(async () => {
  await pool?.end();
  await db?.close();
  if (rawRoot) rmSync(rawRoot, { recursive: true, force: true });
});

/** What an interrupted crawl leaves behind: the raw gzip and its row, but no cleaned output. */
async function seedRawFile(
  instrument: { insCode: string; symbol: string },
  date: string,
  httpStatus = 200,
): Promise<void> {
  if (!db) throw new Error("no test database");
  const stored = writeGzipAtomic(
    rawRoot,
    ticksRelative(instrument.insCode, date),
    Buffer.from(fixture("ticks-zharom-20261017.json")),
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
  await db.prisma.rawFile.create({
    data: {
      kind: "TICKS",
      insCode: instrument.insCode,
      date: yyyymmddToUtcDate(date),
      path: stored.relativePath,
      bytes: stored.bytes,
      sha256: stored.sha256,
      httpStatus,
    },
  });
  void row;
}

it("names only the days a stopped run left with raw files and no report", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  await seedRawFile(ZHAROM, DAY);

  expect(await findUncleanedTickDays(db.prisma)).toEqual([DAY]);

  // A failed response is not a tick payload; the cleaner ignores it, so the day is not "dirty".
  await seedRawFile(AHROM, "20261016", 500);
  expect(await findUncleanedTickDays(db.prisma)).toEqual([DAY]);
});

it("cleans the stranded day and reports it clean afterwards", async ({
  skip,
}: TestContext) => {
  if (!db || !pool) return skip();
  await db.reset();
  await seedRawFile(ZHAROM, DAY);

  const results = await postProcessDays(
    { prisma: db.prisma, pool, rawRoot },
    await findUncleanedTickDays(db.prisma),
  );

  expect(results).toHaveLength(1);
  expect(results[0].from).toBe(DAY);
  expect(results[0].clean.filesRead).toBe(1);
  expect(await db.prisma.qualityReport.count()).toBe(1);
  expect(await db.prisma.tick.count()).toBeGreaterThan(0);
  expect(await findUncleanedTickDays(db.prisma)).toEqual([]);
});

it("runs non-adjacent days separately instead of re-reading the gap", async ({
  skip,
}: TestContext) => {
  if (!db || !pool) return skip();
  await db.reset();
  await seedRawFile(ZHAROM, "20261013");
  await seedRawFile(AHROM, "20261017");

  const results = await postProcessDays(
    { prisma: db.prisma, pool, rawRoot },
    await findUncleanedTickDays(db.prisma),
  );

  expect(results.map((run) => [run.from, run.to])).toEqual([
    ["20261013", "20261013"],
    ["20261017", "20261017"],
  ]);
});

it("names the whole pass up front and counts every file and candle step", async ({
  skip,
}: TestContext) => {
  if (!db || !pool) return skip();
  await db.reset();
  await seedRawFile(ZHAROM, "20261013");
  await seedRawFile(AHROM, "20261017");

  const stages: string[] = [];
  let cleanFiles = 0;
  let candleSteps = 0;
  let totals: { clean: number; candles: number } | null = null;
  const report = {
    setTotals: (clean: number, candles: number) => {
      totals = { clean, candles };
    },
    stage: (next: string) => stages.push(next),
    cleanFile: () => {
      cleanFiles += 1;
    },
    candleStep: () => {
      candleSteps += 1;
    },
  };

  await postProcessDays(
    { prisma: db.prisma, pool, rawRoot },
    await findUncleanedTickDays(db.prisma),
    report,
  );

  // Two non-adjacent days = two runs of one file each; four timeframes per run.
  expect(totals).toEqual({ clean: 2, candles: 8 });
  expect(cleanFiles).toBe(2);
  expect(candleSteps).toBe(8);
  expect(stages).toEqual(["clean", "candles", "clean", "candles"]);
});
