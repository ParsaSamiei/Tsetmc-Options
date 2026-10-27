import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";

/**
 * Loads `fixtures/seed/` into whatever `DATABASE_URL` points at (docs/04, docs/10).
 * Upserts by natural key and never deletes, so running it against a crawled database is safe.
 */
const DIR = path.join(process.cwd(), "fixtures", "seed");

type UnderlyingRow = { insCode: string; symbol: string; name: string | null };
type InstrumentRow = {
  insCode: string;
  symbol: string;
  name: string | null;
  optionType: "CALL" | "PUT" | null;
  underlyingInsCode: string | null;
  strike: number | null;
  expiry: string | null;
  contractSize: number | null;
  typeCode: string | null;
  firstTradeDay: string | null;
  lastTradeDay: string | null;
};
type DailyBarRow = {
  insCode: string;
  date: string;
  priceFirst: number | null;
  priceLast: number | null;
  priceClose: number | null;
  priceHigh: number | null;
  priceLow: number | null;
  volume: string | null;
  tradeCount: number | null;
};
type TickRow = {
  insCode: string;
  ts: string;
  seq: number;
  price: number;
  volume: number;
  tranNo: number | null;
};
type CandleRow = {
  insCode: string;
  timeframe: "M1" | "M5" | "M15" | "H1";
  bucketStart: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: string;
  trades: number;
};
type QualityRow = {
  insCode: string;
  date: string;
  status: "OK" | "MISMATCH" | "MISSING_RAW" | "NO_DAILY" | "PARSE_ERROR";
  ticksParsed: number;
  ticksRejected: number;
  dailyTradeCount: number | null;
  matchRatio: number | null;
  notes: string | null;
};

function read<T>(name: string): T[] {
  return JSON.parse(readFileSync(path.join(DIR, name), "utf8")) as T[];
}

function day(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

async function main(): Promise<void> {
  const underlyings = read<UnderlyingRow>("underlyings.json");
  const instruments = read<InstrumentRow>("instruments.json");
  const dailyBars = read<DailyBarRow>("dailyBars.json");
  const ticks = read<TickRow>("ticks.json");
  const candles = read<CandleRow>("candles.json");
  const quality = read<QualityRow>("qualityReports.json");

  for (const row of underlyings) {
    await prisma.underlying.upsert({
      where: { insCode: row.insCode },
      create: row,
      update: { symbol: row.symbol, name: row.name },
    });
  }

  const underlyingIds = new Map(
    (
      await prisma.underlying.findMany({
        where: { insCode: { in: underlyings.map((row) => row.insCode) } },
        select: { id: true, insCode: true },
      })
    ).map((row) => [row.insCode, row.id]),
  );

  for (const row of instruments) {
    const data = {
      symbol: row.symbol,
      name: row.name,
      optionType: row.optionType ?? undefined,
      underlyingId: row.underlyingInsCode
        ? underlyingIds.get(row.underlyingInsCode)
        : undefined,
      strike: row.strike,
      expiry: row.expiry ? day(row.expiry) : null,
      contractSize: row.contractSize,
      typeCode: row.typeCode,
      firstTradeDay: row.firstTradeDay ? day(row.firstTradeDay) : null,
      lastTradeDay: row.lastTradeDay ? day(row.lastTradeDay) : null,
    };
    await prisma.instrument.upsert({
      where: { insCode: row.insCode },
      create: { insCode: row.insCode, ...data },
      update: data,
    });
  }

  const instrumentIds = new Map(
    (
      await prisma.instrument.findMany({
        where: { insCode: { in: instruments.map((row) => row.insCode) } },
        select: { id: true, insCode: true },
      })
    ).map((row) => [row.insCode, row.id]),
  );
  const idOf = (insCode: string): number => {
    const id = instrumentIds.get(insCode);
    if (id === undefined)
      throw new Error(`seed row for unknown contract ${insCode}`);
    return id;
  };

  for (const row of dailyBars) {
    const instrumentId = idOf(row.insCode);
    await prisma.dailyBar.upsert({
      where: { instrumentId_date: { instrumentId, date: day(row.date) } },
      create: {
        instrumentId,
        date: day(row.date),
        priceFirst: row.priceFirst,
        priceLast: row.priceLast,
        priceClose: row.priceClose,
        priceHigh: row.priceHigh,
        priceLow: row.priceLow,
        volume: row.volume === null ? null : BigInt(row.volume),
        tradeCount: row.tradeCount,
      },
      update: {
        priceFirst: row.priceFirst,
        priceLast: row.priceLast,
        priceClose: row.priceClose,
        priceHigh: row.priceHigh,
        priceLow: row.priceLow,
        volume: row.volume === null ? null : BigInt(row.volume),
        tradeCount: row.tradeCount,
      },
    });
  }

  const created = await prisma.tick.createMany({
    data: ticks.map((row) => ({
      instrumentId: idOf(row.insCode),
      ts: new Date(row.ts),
      seq: row.seq,
      price: row.price,
      volume: row.volume,
      tranNo: row.tranNo,
    })),
    skipDuplicates: true,
  });

  const built = await prisma.candle.createMany({
    data: candles.map((row) => ({
      instrumentId: idOf(row.insCode),
      timeframe: row.timeframe,
      bucketStart: new Date(row.bucketStart),
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      volume: BigInt(row.volume),
      trades: row.trades,
    })),
    skipDuplicates: true,
  });

  for (const row of quality) {
    const instrumentId = idOf(row.insCode);
    const data = {
      status: row.status,
      ticksParsed: row.ticksParsed,
      ticksRejected: row.ticksRejected,
      dailyTradeCount: row.dailyTradeCount,
      matchRatio: row.matchRatio,
      notes: row.notes,
    };
    await prisma.qualityReport.upsert({
      where: { instrumentId_date: { instrumentId, date: day(row.date) } },
      create: { instrumentId, date: day(row.date), ...data },
      update: data,
    });
  }

  console.log(
    `seeded ${underlyings.length} underlyings, ${instruments.length} contracts, ` +
      `${dailyBars.length} daily bars, ${created.count} ticks, ${built.count} candles, ` +
      `${quality.length} quality rows`,
  );
}

void main().finally(() => prisma.$disconnect());
