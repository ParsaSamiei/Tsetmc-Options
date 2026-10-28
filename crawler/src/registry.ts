import type { OptionType, PrismaClient } from "@prisma/client";
import { classifyInstrument, parseOptionName } from "@/lib/classify";
import { yyyymmddToUtcDate } from "@/lib/dates";
import type {
  OptionWatchRow,
  RawDayInstrument,
  RawInstrumentInfo,
} from "@/lib/parse";
import {
  normalizeFaSymbol,
  type UnderlyingSeed,
  underlyingsFromDiscoverDay,
} from "@/lib/underlying";

export function minDate(a: Date | null, b: Date): Date {
  return a && a < b ? a : b;
}

export function maxDate(a: Date | null, b: Date): Date {
  return a && a > b ? a : b;
}

export async function upsertFromDiscoverRow(
  prisma: PrismaClient,
  row: RawDayInstrument,
  yyyymmdd: string,
): Promise<"CALL" | "PUT" | "SKIP"> {
  const classified = classifyInstrument({
    yVal: "",
    name: row.name,
    flow: 3,
  });
  if (classified.kind === "NOT_OPTION") return "SKIP";
  const day = yyyymmddToUtcDate(yyyymmdd);
  const traded = row.tradeCount > 0;
  const existing = await prisma.instrument.findUnique({
    where: { insCode: row.insCode },
  });
  await prisma.instrument.upsert({
    where: { insCode: row.insCode },
    create: {
      insCode: row.insCode,
      symbol: row.symbol,
      name: row.name,
      optionType: classified.kind as OptionType,
      strike: classified.strike,
      expiry: classified.expiryIso
        ? yyyymmddToUtcDate(classified.expiryIso.replaceAll("-", ""))
        : null,
      typeCode: classified.evidence,
      firstTradeDay: traded ? day : null,
      lastTradeDay: traded ? day : null,
    },
    update: {
      symbol: row.symbol,
      name: row.name,
      optionType: classified.kind as OptionType,
      strike: classified.strike ?? existing?.strike,
      expiry: classified.expiryIso
        ? yyyymmddToUtcDate(classified.expiryIso.replaceAll("-", ""))
        : existing?.expiry,
      firstTradeDay: traded
        ? minDate(existing?.firstTradeDay ?? null, day)
        : existing?.firstTradeDay,
      lastTradeDay: traded
        ? maxDate(existing?.lastTradeDay ?? null, day)
        : existing?.lastTradeDay,
    },
  });
  return classified.kind;
}

export async function applyInstrumentInfo(
  prisma: PrismaClient,
  info: RawInstrumentInfo,
): Promise<"CALL" | "PUT" | "NOT_OPTION"> {
  const classified = classifyInstrument(info);
  if (classified.kind === "NOT_OPTION") return "NOT_OPTION";
  await prisma.instrument.upsert({
    where: { insCode: info.insCode },
    create: {
      insCode: info.insCode,
      symbol: info.symbol,
      name: info.name,
      optionType: classified.kind,
      strike: classified.strike,
      expiry: classified.expiryIso
        ? yyyymmddToUtcDate(classified.expiryIso.replaceAll("-", ""))
        : null,
      contractSize: info.contractSize,
      typeCode: info.yVal,
    },
    update: {
      symbol: info.symbol,
      name: info.name,
      optionType: classified.kind,
      strike: classified.strike ?? undefined,
      expiry: classified.expiryIso
        ? yyyymmddToUtcDate(classified.expiryIso.replaceAll("-", ""))
        : undefined,
      contractSize: info.contractSize,
      typeCode: info.yVal,
    },
  });
  return classified.kind;
}

export async function upsertUnderlyingSeeds(
  prisma: PrismaClient,
  seeds: UnderlyingSeed[],
): Promise<number> {
  for (const seed of seeds) {
    await prisma.underlying.upsert({
      where: { insCode: seed.insCode },
      create: {
        insCode: seed.insCode,
        symbol: seed.symbol,
        name: seed.name,
      },
      update: { symbol: seed.symbol, name: seed.name },
    });
  }
  return seeds.length;
}

export async function upsertUnderlyingsFromDiscover(
  prisma: PrismaClient,
  rows: RawDayInstrument[],
): Promise<{ underlyings: number; unmatchedHints: string[] }> {
  const { seeds, unmatchedHints } = underlyingsFromDiscoverDay(rows);
  await upsertUnderlyingSeeds(prisma, seeds);
  return { underlyings: seeds.length, unmatchedHints };
}

export async function upsertWatchUnderlyings(
  prisma: PrismaClient,
  rows: OptionWatchRow[],
): Promise<number> {
  const unique = new Map<string, OptionWatchRow>();
  for (const row of rows) unique.set(row.uaInsCode, row);
  return upsertUnderlyingSeeds(
    prisma,
    [...unique.values()].map((row) => ({
      insCode: row.uaInsCode,
      symbol: row.uaSymbol,
      name: row.uaSymbol,
      via: "option-watch" as const,
    })),
  );
}

/**
 * Attach contracts to their underlying. The watch row is exact when there is one; otherwise the
 * underlying named in the option's own name is looked up, which is all a crawl has — discover days
 * list contracts, not their underlying codes.
 */
export async function linkInstruments(
  prisma: PrismaClient,
  watch: OptionWatchRow[],
  opts: { onlyUnlinked?: boolean } = {},
): Promise<{ linked: number; unlinked: number }> {
  const byOption = new Map<string, OptionWatchRow>();
  for (const row of watch) {
    byOption.set(row.insCodeC, row);
    byOption.set(row.insCodeP, row);
  }
  const underlyings = await prisma.underlying.findMany();
  const byIns = new Map(underlyings.map((row) => [row.insCode, row]));
  const bySymbol = new Map(underlyings.map((row) => [row.symbol, row]));

  const instruments = await prisma.instrument.findMany({
    where: opts.onlyUnlinked ? { underlyingId: null } : {},
  });
  let linked = 0;
  let unlinked = 0;
  for (const instrument of instruments) {
    const watchRow = byOption.get(instrument.insCode);
    let underlying = watchRow ? byIns.get(watchRow.uaInsCode) : undefined;
    if (!underlying) {
      const parsed = parseOptionName(instrument.name ?? "");
      if (parsed) {
        underlying = bySymbol.get(parsed.underlyingHint);
        if (!underlying) {
          const hintN = normalizeFaSymbol(parsed.underlyingHint);
          const prefix = underlyings.filter((row) => {
            const hay = normalizeFaSymbol(row.symbol);
            return hay.startsWith(hintN) || hintN.startsWith(hay);
          });
          if (prefix.length === 1) underlying = prefix[0];
        }
      }
    }
    if (!underlying) {
      unlinked += 1;
      continue;
    }
    const expiry = watchRow?.endDate
      ? yyyymmddToUtcDate(watchRow.endDate)
      : instrument.expiry;
    const strike = watchRow?.strike ?? instrument.strike;
    await prisma.instrument.update({
      where: { id: instrument.id },
      data: {
        underlyingId: underlying.id,
        strike,
        expiry,
        contractSize: watchRow?.contractSize ?? instrument.contractSize,
      },
    });
    linked += 1;
  }
  return { linked, unlinked };
}

export async function registryCounts(prisma: PrismaClient) {
  const [instruments, calls, puts, unlinked, underlyings] = await Promise.all([
    prisma.instrument.count(),
    prisma.instrument.count({ where: { optionType: "CALL" } }),
    prisma.instrument.count({ where: { optionType: "PUT" } }),
    prisma.instrument.count({ where: { underlyingId: null } }),
    prisma.underlying.count(),
  ]);
  return { instruments, calls, puts, unlinked, underlyings };
}
