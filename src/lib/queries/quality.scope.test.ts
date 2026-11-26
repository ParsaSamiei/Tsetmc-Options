import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  type TestContext,
} from "vitest";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";
import { collectQuality, qualityGapCsv, qualityMarkdown } from "./quality";

let db: TestDatabase | null = null;

beforeAll(async () => {
  if (await databaseAvailable()) db = await createTestDatabase();
});

afterAll(async () => {
  await db?.close();
});

/**
 * The 1403+ export must not silently inherit a 1402 row from any of the nine aggregates:
 * tick totals, status counts, day coverage, year coverage, gaps, underlyings, expiry check.
 */
describe("date-scoped quality run", () => {
  it("excludes trading days before --from from every number and export", async ({
    skip,
  }: TestContext) => {
    if (!db) return skip();
    await db.reset();

    const underlying = await db.prisma.underlying.create({
      data: { insCode: "underlying-1", symbol: "A" },
    });
    const expired = await db.prisma.instrument.create({
      data: {
        insCode: "old-contract",
        symbol: "OLD",
        underlyingId: underlying.id,
        expiry: new Date("2023-12-01T00:00:00.000Z"),
      },
    });
    const current = await db.prisma.instrument.create({
      data: {
        insCode: "new-contract",
        symbol: "NEW",
        underlyingId: underlying.id,
        expiry: new Date("2026-12-19T00:00:00.000Z"),
      },
    });
    const day1402 = new Date("2023-08-01T00:00:00.000Z");
    const day1405 = new Date("2026-10-17T00:00:00.000Z");
    await db.prisma.qualityReport.createMany({
      data: [
        {
          instrumentId: expired.id,
          date: day1402,
          status: "OK",
          ticksParsed: 100,
          ticksRejected: 0,
          dailyTradeCount: 100,
          matchRatio: 1,
        },
        {
          instrumentId: current.id,
          date: day1405,
          status: "MISMATCH",
          ticksParsed: 5,
          ticksRejected: 1,
          dailyTradeCount: 10,
          matchRatio: 0.5,
        },
      ],
    });
    await db.prisma.dailyBar.createMany({
      data: [
        { instrumentId: expired.id, date: day1402, tradeCount: 100 },
        { instrumentId: current.id, date: day1405, tradeCount: 10 },
      ],
    });

    const all = await collectQuality(db.prisma, { gapLimit: 7 });
    const scoped = await collectQuality(db.prisma, {
      gapLimit: 7,
      from: "2024-03-20", // 1403-01-01
      to: "2027-01-01",
    });

    expect(all.ticksTotal).toBe(105);
    expect(all.checks.expiredContractsCovered).toBe(true);

    expect(scoped.scope).toEqual({ from: "2024-03-20", to: "2027-01-01" });
    expect(scoped.ticksTotal).toBe(5);
    expect(scoped.reportRows).toBe(1);
    expect(scoped.tradingDays).toBe(1);
    expect(scoped.tradingDaysWithRaw).toBe(0);
    expect(scoped.statusDays).toEqual({ MISMATCH: 1 });
    expect(scoped.gapTotal).toBe(1);
    expect(scoped.gaps.map((row) => row.date)).toEqual(["2026-10-17"]);
    expect(scoped.coverageByJalaliYear.map((row) => row.jalaliYear)).toEqual([
      1405,
    ]);
    // Expired 1402 contract had ticks only in the excluded year.
    expect(scoped.checks.expiredContractsCovered).toBe(false);

    const markdown = qualityMarkdown(scoped);
    expect(markdown).toContain(
      "Date scope: 2024-03-20 (inclusive) → 2027-01-01 (exclusive)",
    );
    expect(markdown).not.toContain("| 1402 |");
    const csv = qualityGapCsv(scoped);
    expect(csv).toContain("NEW");
    expect(csv).not.toContain("OLD");
  });
});
