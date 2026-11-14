import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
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
import { discoverDays, ingestRaw, tickDays } from "./ingest";
import { dailyRelative, infoRelative, writeGzipAtomic } from "./rawStore";

const ZHAROM = "637801642303120";
const DAY = "20261017";

let db: TestDatabase | null = null;
let pool: Pool | null = null;
let rawRoot = "";

const fixturePath = (name: string) =>
  path.join(process.cwd(), "fixtures/raw", name);
const fixture = (name: string) => readFileSync(fixturePath(name), "utf8");

/** Assemble a miniature raw store from the real fixtures, exactly as a crawl would leave it. */
function buildRawStore(): void {
  const copyGz = (relative: string, fixtureName: string) => {
    const dest = path.join(rawRoot, relative);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(fixturePath(fixtureName), dest);
  };
  copyGz(
    `discover/${DAY}.json.gz`,
    `instruments-history-in-day-${DAY}.json.gz`,
  );
  copyGz(
    "watch/option-market-watch-1.json.gz",
    "option-market-watch-1.json.gz",
  );
  writeGzipAtomic(
    rawRoot,
    ["ticks", ZHAROM, `${DAY}.json.gz`],
    Buffer.from(fixture(`ticks-zharom-${DAY}.json`)),
  );
  writeGzipAtomic(
    rawRoot,
    infoRelative(ZHAROM),
    Buffer.from(fixture("instrument-info-option-zharom.json")),
  );
  writeGzipAtomic(
    rawRoot,
    dailyRelative(ZHAROM),
    Buffer.from(fixture("daily-list-option-zharom-0.json")),
  );
}

beforeAll(async () => {
  rawRoot = mkdtempSync(path.join(tmpdir(), "tsetmc-ingest-"));
  buildRawStore();
  if (await databaseAvailable()) {
    db = await createTestDatabase();
    pool = new Pool({ connectionString: db.url, max: 2 });
  }
});

afterAll(async () => {
  await pool?.end();
  await db?.close();
  if (rawRoot) rmSync(rawRoot, { recursive: true, force: true });
});

function ingest(dryRun: boolean) {
  if (!db || !pool) throw new Error("no test database");
  return ingestRaw({ prisma: db.prisma, pool, rawRoot, dryRun });
}

it("lists the discover days and tick files actually on disk", () => {
  expect(discoverDays(rawRoot)).toEqual([DAY]);
  expect(tickDays(rawRoot)).toContainEqual({ insCode: ZHAROM, yyyymmdd: DAY });
});

it("rebuilds instruments, bars, ticks, quality and candles from raw", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const summary = await ingest(false);

  expect(summary.discover).toBe(1);
  expect(summary.tickFiles).toBe(1);
  expect(summary.tickFilesNonJson).toBe(0);
  expect(summary.clean.ticksWritten).toBeGreaterThan(0);

  const instrument = await db.prisma.instrument.findUnique({
    where: { insCode: ZHAROM },
  });
  expect(instrument).not.toBeNull();
  expect(instrument?.optionType).not.toBeNull();
  if (!instrument) throw new Error("instrument not rebuilt");

  const bars = await db.prisma.dailyBar.count({
    where: { instrument: { insCode: ZHAROM } },
  });
  expect(bars).toBeGreaterThan(0);

  const raw = await db.prisma.rawFile.findUnique({
    where: {
      kind_insCode_date: {
        kind: "TICKS",
        insCode: ZHAROM,
        date: yyyymmddToUtcDate(DAY),
      },
    },
  });
  expect(raw?.httpStatus).toBe(200);

  const ticks = await db.prisma.tick.count({
    where: { instrumentId: instrument.id },
  });
  expect(ticks).toBeGreaterThan(0);

  const quality = await db.prisma.qualityReport.findFirst({
    where: { instrument: { insCode: ZHAROM }, date: yyyymmddToUtcDate(DAY) },
  });
  expect(quality).not.toBeNull();

  expect(await db.prisma.candle.count()).toBeGreaterThan(0);
});

it("previews counts in dry run without writing anything", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const summary = await ingest(true);
  expect(summary.discover).toBe(1);
  expect(summary.tickFiles).toBe(1);
  expect(await db.prisma.instrument.count()).toBe(0);
  expect(await db.prisma.tick.count()).toBe(0);
  expect(await db.prisma.rawFile.count()).toBe(0);
});

it("indexes a kept failure body as httpStatus 0 so the cleaner skips it", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const badDay = "20261018";
  writeGzipAtomic(
    rawRoot,
    ["ticks", ZHAROM, `${badDay}.json.gz`],
    Buffer.from("The operation was aborted due to timeout"),
  );
  const summary = await ingest(false);
  expect(summary.tickFilesNonJson).toBe(1);

  const bad = await db.prisma.rawFile.findUnique({
    where: {
      kind_insCode_date: {
        kind: "TICKS",
        insCode: ZHAROM,
        date: yyyymmddToUtcDate(badDay),
      },
    },
  });
  expect(bad?.httpStatus).toBe(0);
  const instrument = await db.prisma.instrument.findUnique({
    where: { insCode: ZHAROM },
  });
  if (!instrument) throw new Error("instrument not rebuilt");
  expect(
    await db.prisma.tick.count({
      where: {
        instrumentId: instrument.id,
        ts: {
          gte: yyyymmddToUtcDate(badDay),
          lt: new Date(yyyymmddToUtcDate(badDay).getTime() + 86_400_000),
        },
      },
    }),
  ).toBe(0);
});
