import { parseOptionName } from "./classify";
import {
  isOptionCandidate,
  type OptionWatchRow,
  type RawDayInstrument,
} from "./parse";

export type UnderlyingSeed = {
  insCode: string;
  symbol: string;
  name: string;
  via: "exact-symbol" | "prefix-symbol" | "option-watch";
};

/** Strip spaces, dots and ZWNJ so "جوانه.ك" can match "جوانه كوچك". */
export function normalizeFaSymbol(value: string): string {
  return value.replace(/[\s.\u200c\u200d]/g, "");
}

export function matchCashUnderlying(
  hint: string,
  cash: RawDayInstrument[],
): { row: RawDayInstrument; via: "exact-symbol" | "prefix-symbol" } | null {
  const exact = cash.find((row) => row.symbol === hint);
  if (exact) return { row: exact, via: "exact-symbol" };
  const needle = normalizeFaSymbol(hint);
  if (!needle) return null;
  const prefix = cash.filter((row) => {
    const hay = normalizeFaSymbol(row.symbol);
    return hay.startsWith(needle) || needle.startsWith(hay);
  });
  if (prefix.length === 0) return null;
  prefix.sort((a, b) => {
    const aDigit = /\d$/.test(a.symbol) ? 1 : 0;
    const bDigit = /\d$/.test(b.symbol) ? 1 : 0;
    if (aDigit !== bDigit) return aDigit - bDigit;
    return a.symbol.length - b.symbol.length;
  });
  return { row: prefix[0], via: "prefix-symbol" };
}

export function underlyingsFromDiscoverDay(rows: RawDayInstrument[]): {
  options: number;
  seeds: UnderlyingSeed[];
  unmatchedHints: string[];
} {
  const cash = rows.filter((row) => !isOptionCandidate(row));
  const options = rows.filter(isOptionCandidate);
  const hints = new Set<string>();
  for (const row of options) {
    const parsed = parseOptionName(row.name);
    if (parsed) hints.add(parsed.underlyingHint);
  }
  const byIns = new Map<string, UnderlyingSeed>();
  const unmatchedHints: string[] = [];
  for (const hint of hints) {
    const match = matchCashUnderlying(hint, cash);
    if (!match) {
      unmatchedHints.push(hint);
      continue;
    }
    byIns.set(match.row.insCode, {
      insCode: match.row.insCode,
      symbol: match.row.symbol,
      name: match.row.name,
      via: match.via,
    });
  }
  return {
    options: options.length,
    seeds: [...byIns.values()],
    unmatchedHints,
  };
}

export function underlyingsFromWatch(rows: OptionWatchRow[]): UnderlyingSeed[] {
  const byIns = new Map<string, UnderlyingSeed>();
  for (const row of rows) {
    byIns.set(row.uaInsCode, {
      insCode: row.uaInsCode,
      symbol: row.uaSymbol,
      name: row.uaSymbol,
      via: "option-watch",
    });
  }
  return [...byIns.values()];
}

export function unionUnderlyingSeeds(
  ...groups: UnderlyingSeed[][]
): UnderlyingSeed[] {
  const byIns = new Map<string, UnderlyingSeed>();
  for (const group of groups) {
    for (const seed of group) {
      const existing = byIns.get(seed.insCode);
      if (!existing) {
        byIns.set(seed.insCode, seed);
        continue;
      }
      if (seed.name.length > (existing.name?.length ?? 0)) {
        byIns.set(seed.insCode, { ...existing, name: seed.name });
      }
    }
  }
  return [...byIns.values()].sort((a, b) =>
    a.symbol.localeCompare(b.symbol, "fa"),
  );
}
