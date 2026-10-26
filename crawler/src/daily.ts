import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { yyyymmddToUtcDate } from "@/lib/dates";
import { barDate, tickJobsFromBars } from "@/lib/plan";
import { parseClosingPriceDailyList, type RawDailyBar } from "@/lib/parse";
import { closingPriceDailyListUrl } from "@/lib/tsetmc";
import type { FetchFn } from "./http";
import {
  dailyRelative,
  rawExists,
  readGzip,
  writeGzipAtomic,
} from "./rawStore";
import { maxDate, minDate } from "./registry";

const KNOWN_DAILY: Record<string, string> = {
  "637801642303120": "daily-list-option-zharom-0.json",
};

function toInt(value: number): number {
  return Math.round(value);
}

function fixtureDailyBody(insCode: string): string | null {
  const name = KNOWN_DAILY[insCode];
  if (!name) return null;
  const file = path.join(process.cwd(), "fixtures/raw", name);
  if (!existsSync(file)) return null;
  return readFileSync(file, "utf8");
}

function loadDailyBody(rawRoot: string, insCode: string): string | null {
  if (rawExists(rawRoot, dailyRelative(insCode))) {
    return readGzip(rawRoot, dailyRelative(insCode).join("/")).toString("utf8");
  }
  return fixtureDailyBody(insCode);
}

export async function upsertDailyBars(
  prisma: PrismaClient,
  insCode: string,
  bars: RawDailyBar[],
): Promise<{ bars: number; withTrades: number }> {
  await prisma.instrument.upsert({
    where: { insCode },
    create: { insCode, symbol: insCode, name: insCode },
    update: {},
  });
  const instrument = await prisma.instrument.findUniqueOrThrow({
    where: { insCode },
  });
  for (const bar of bars) {
    const date = barDate(bar);
    await prisma.dailyBar.upsert({
      where: {
        instrumentId_date: { instrumentId: instrument.id, date },
      },
      create: {
        instrumentId: instrument.id,
        date,
        priceFirst: toInt(bar.priceFirst),
        priceLast: toInt(bar.priceLast),
        priceClose: toInt(bar.priceClose),
        priceHigh: toInt(bar.priceHigh),
        priceLow: toInt(bar.priceLow),
        volume: BigInt(toInt(bar.volume)),
        tradeCount: toInt(bar.tradeCount),
      },
      update: {
        priceFirst: toInt(bar.priceFirst),
        priceLast: toInt(bar.priceLast),
        priceClose: toInt(bar.priceClose),
        priceHigh: toInt(bar.priceHigh),
        priceLow: toInt(bar.priceLow),
        volume: BigInt(toInt(bar.volume)),
        tradeCount: toInt(bar.tradeCount),
      },
    });
  }
  const traded = tickJobsFromBars(bars);
  if (traded.length > 0) {
    const first = yyyymmddToUtcDate(traded[0].yyyymmdd);
    const last = yyyymmddToUtcDate(traded[traded.length - 1].yyyymmdd);
    await prisma.instrument.update({
      where: { id: instrument.id },
      data: {
        firstTradeDay: minDate(instrument.firstTradeDay, first),
        lastTradeDay: maxDate(instrument.lastTradeDay, last),
      },
    });
  }
  return { bars: bars.length, withTrades: traded.length };
}

export async function processDaily(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  insCode: string;
  offline: boolean;
  dryRun: boolean;
  fetch?: FetchFn;
  baseUrl: string;
}): Promise<{
  kind: string;
  httpStatus: number;
  bars: number;
  withTrades: number;
}> {
  let body = loadDailyBody(opts.rawRoot, opts.insCode);
  let httpStatus = body ? 200 : 0;
  if (!body) {
    if (opts.offline) {
      return { kind: "SKIPPED_NO_RAW", httpStatus: 0, bars: 0, withTrades: 0 };
    }
    if (!opts.fetch) throw new Error("fetch missing");
    const fetched = await opts.fetch(
      closingPriceDailyListUrl(opts.insCode, 0, opts.baseUrl),
    );
    httpStatus = fetched.status;
    if (fetched.kind !== "ok") {
      throw Object.assign(
        new Error(`daily ${opts.insCode} HTTP ${fetched.status}`),
        {
          httpStatus,
          kind: fetched.kind,
          body: fetched.body,
        },
      );
    }
    body = fetched.body;
  }
  const bars = parseClosingPriceDailyList(body);
  if (opts.dryRun) {
    return {
      kind: "DRY",
      httpStatus,
      bars: bars.length,
      withTrades: tickJobsFromBars(bars).length,
    };
  }
  const stored = writeGzipAtomic(
    opts.rawRoot,
    dailyRelative(opts.insCode),
    Buffer.from(body),
  );
  await opts.prisma.rawFile.upsert({
    where: {
      kind_insCode_date: {
        kind: "DAILY_HISTORY",
        insCode: opts.insCode,
        date: new Date(Date.UTC(1970, 0, 1)),
      },
    },
    create: {
      kind: "DAILY_HISTORY",
      insCode: opts.insCode,
      date: new Date(Date.UTC(1970, 0, 1)),
      path: stored.relativePath,
      bytes: stored.bytes,
      sha256: stored.sha256,
      httpStatus,
    },
    update: {
      path: stored.relativePath,
      bytes: stored.bytes,
      sha256: stored.sha256,
      httpStatus,
    },
  });
  const written = await upsertDailyBars(opts.prisma, opts.insCode, bars);
  return { kind: "DONE", httpStatus, ...written };
}
