import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";

/**
 * Writes `fixtures/seed/` from the crawl database so a clean clone can run the app without
 * crawling (docs/04). Rows are keyed by `insCode`, never by numeric id, so the dump loads into
 * a database whose sequences start at 1.
 */
const OUT_DIR = path.join(process.cwd(), "fixtures", "seed");
const CONTRACTS = 6;

function write(name: string, rows: unknown[]): void {
  writeFileSync(
    path.join(OUT_DIR, name),
    `${JSON.stringify(rows, null, 2)}\n`,
    "utf8",
  );
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  const busiest = await prisma.$queryRaw<{ instrumentId: number }[]>`
    SELECT "instrumentId"
    FROM "Tick"
    GROUP BY "instrumentId"
    ORDER BY count(*) DESC
    LIMIT ${CONTRACTS}
  `;
  const ids = busiest.map((row) => row.instrumentId);
  if (ids.length === 0) {
    throw new Error(
      "the database has no ticks; run the crawler (or a clean of a raw fixture) first",
    );
  }

  const instruments = await prisma.instrument.findMany({
    where: { id: { in: ids } },
    include: { underlying: true },
    orderBy: { id: "asc" },
  });

  const underlyingIds = [
    ...new Set(
      instruments
        .map((row) => row.underlyingId)
        .filter((id): id is number => id !== null),
    ),
  ];
  const underlyings = await prisma.underlying.findMany({
    where: { id: { in: underlyingIds } },
    orderBy: { id: "asc" },
  });

  const [dailyBars, ticks, candles, quality] = await Promise.all([
    prisma.dailyBar.findMany({
      where: { instrumentId: { in: ids } },
      orderBy: [{ instrumentId: "asc" }, { date: "asc" }],
    }),
    prisma.tick.findMany({
      where: { instrumentId: { in: ids } },
      orderBy: [{ instrumentId: "asc" }, { ts: "asc" }, { seq: "asc" }],
    }),
    prisma.candle.findMany({
      where: { instrumentId: { in: ids } },
      orderBy: [
        { instrumentId: "asc" },
        { timeframe: "asc" },
        { bucketStart: "asc" },
      ],
    }),
    prisma.qualityReport.findMany({
      where: { instrumentId: { in: ids } },
      orderBy: [{ instrumentId: "asc" }, { date: "asc" }],
    }),
  ]);

  write(
    "underlyings.json",
    underlyings.map((row) => ({
      insCode: row.insCode,
      symbol: row.symbol,
      name: row.name,
    })),
  );
  write(
    "instruments.json",
    instruments.map((row) => ({
      insCode: row.insCode,
      symbol: row.symbol,
      name: row.name,
      optionType: row.optionType,
      underlyingInsCode: row.underlying?.insCode ?? null,
      strike: row.strike,
      expiry: row.expiry?.toISOString().slice(0, 10) ?? null,
      contractSize: row.contractSize,
      typeCode: row.typeCode,
      firstTradeDay: row.firstTradeDay?.toISOString().slice(0, 10) ?? null,
      lastTradeDay: row.lastTradeDay?.toISOString().slice(0, 10) ?? null,
    })),
  );
  write(
    "dailyBars.json",
    dailyBars.map((row) => ({
      insCode: instruments.find((i) => i.id === row.instrumentId)?.insCode,
      date: row.date.toISOString().slice(0, 10),
      priceFirst: row.priceFirst,
      priceLast: row.priceLast,
      priceClose: row.priceClose,
      priceHigh: row.priceHigh,
      priceLow: row.priceLow,
      volume: row.volume === null ? null : String(row.volume),
      tradeCount: row.tradeCount,
    })),
  );
  write(
    "ticks.json",
    ticks.map((row) => ({
      insCode: instruments.find((i) => i.id === row.instrumentId)?.insCode,
      ts: row.ts.toISOString(),
      seq: row.seq,
      price: row.price,
      volume: row.volume,
      tranNo: row.tranNo,
    })),
  );
  write(
    "candles.json",
    candles.map((row) => ({
      insCode: instruments.find((i) => i.id === row.instrumentId)?.insCode,
      timeframe: row.timeframe,
      bucketStart: row.bucketStart.toISOString(),
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      volume: String(row.volume),
      trades: row.trades,
    })),
  );
  write(
    "qualityReports.json",
    quality.map((row) => ({
      insCode: instruments.find((i) => i.id === row.instrumentId)?.insCode,
      date: row.date.toISOString().slice(0, 10),
      status: row.status,
      ticksParsed: row.ticksParsed,
      ticksRejected: row.ticksRejected,
      dailyTradeCount: row.dailyTradeCount,
      matchRatio: row.matchRatio,
      notes: row.notes,
    })),
  );

  const days = [
    ...new Set(ticks.map((row) => row.ts.toISOString().slice(0, 10))),
  ].sort();
  writeFileSync(
    path.join(OUT_DIR, "manifest.json"),
    `${JSON.stringify(
      {
        note: "A real slice of the crawl database, exported by `npm run seed:export`. Load it with `npm run seed`.",
        contracts: instruments.map((row) => row.symbol),
        days,
        counts: {
          underlyings: underlyings.length,
          instruments: instruments.length,
          dailyBars: dailyBars.length,
          ticks: ticks.length,
          candles: candles.length,
          qualityReports: quality.length,
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(`wrote ${OUT_DIR}`);
}

void main().finally(() => prisma.$disconnect());
