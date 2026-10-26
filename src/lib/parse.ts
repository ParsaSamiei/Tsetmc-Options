import { parseTsetmcJson } from "./tsetmc";

export type RawTick = {
  /** trade sequence within the day; absent rows are handled by the cleaner (docs/06) */
  nTran: number | null;
  hEven: number;
  pTran: number;
  qTitTran: number;
  canceled: number;
};

export type RawDailyBar = {
  insCode: string;
  dEven: number;
  priceFirst: number;
  priceLast: number;
  priceClose: number;
  priceHigh: number;
  priceLow: number;
  volume: number;
  tradeCount: number;
  value: number;
};

export type RawInstrumentInfo = {
  insCode: string;
  symbol: string;
  name: string;
  latinCode: string | null;
  yVal: string;
  flow: number;
  flowTitle: string;
  contractSize: number;
  typeCode: string;
};

type TradeHistoryResponse = {
  tradeHistory: Array<Record<string, unknown>>;
};

type DailyListResponse = {
  closingPriceDaily: Array<Record<string, unknown>> | Record<string, unknown>;
};

type InstrumentInfoResponse = {
  instrumentInfo: Record<string, unknown>;
};

function requireNumber(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`expected numeric ${key}`);
  }
  return value;
}

function nullableNumber(
  row: Record<string, unknown>,
  key: string,
): number | null {
  const value = row[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asInsCode(value: unknown): string {
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  throw new Error("expected insCode");
}

export function parseTradeHistory(raw: string): RawTick[] {
  if (raw.trim() === "") {
    throw new Error("empty body");
  }
  const data = parseTsetmcJson<TradeHistoryResponse>(raw);
  if (!Array.isArray(data.tradeHistory)) {
    throw new Error("missing tradeHistory");
  }
  return data.tradeHistory.map((row) => ({
    nTran: nullableNumber(row, "nTran"),
    hEven: requireNumber(row, "hEven"),
    pTran: requireNumber(row, "pTran"),
    qTitTran: requireNumber(row, "qTitTran"),
    canceled: requireNumber(row, "canceled"),
  }));
}

/** API returns newest first. Cleaner stores oldest first, using nTran as the order key. */
export function ticksAscending(ticks: RawTick[]): RawTick[] {
  return [...ticks].sort((a, b) => (a.nTran ?? 0) - (b.nTran ?? 0));
}

export function parseClosingPriceDailyList(raw: string): RawDailyBar[] {
  const data = parseTsetmcJson<DailyListResponse>(raw);
  const rows = Array.isArray(data.closingPriceDaily)
    ? data.closingPriceDaily
    : data.closingPriceDaily
      ? [data.closingPriceDaily]
      : [];
  return rows.map((row) => ({
    insCode: asInsCode(row.insCode),
    dEven: requireNumber(row, "dEven"),
    priceFirst: requireNumber(row, "priceFirst"),
    priceLast: requireNumber(row, "pDrCotVal"),
    priceClose: requireNumber(row, "pClosing"),
    priceHigh: requireNumber(row, "priceMax"),
    priceLow: requireNumber(row, "priceMin"),
    volume: requireNumber(row, "qTotTran5J"),
    tradeCount: requireNumber(row, "zTotTran"),
    value: requireNumber(row, "qTotCap"),
  }));
}

export function parseInstrumentInfo(raw: string): RawInstrumentInfo {
  const data = parseTsetmcJson<InstrumentInfoResponse>(raw);
  const info = data.instrumentInfo;
  if (!info) throw new Error("missing instrumentInfo");
  return {
    insCode: asInsCode(info.insCode),
    symbol: optionalString(info.lVal18AFC) ?? "",
    name: optionalString(info.lVal30) ?? "",
    latinCode: optionalString(info.lVal18),
    yVal: optionalString(info.yVal) ?? "",
    flow: requireNumber(info, "flow"),
    flowTitle: optionalString(info.flowTitle) ?? "",
    contractSize: requireNumber(info, "contractSize"),
    typeCode: optionalString(info.yVal) ?? "",
  };
}

type HistoryInDayResponse = {
  closingPriceDailyHistoryWithInstDetails: Array<Record<string, unknown>>;
};

export type RawDayInstrument = {
  insCode: string;
  symbol: string;
  name: string;
  instrumentID: string;
  tradeCount: number;
};

export type OptionWatchRow = {
  insCodeC: string;
  insCodeP: string;
  uaInsCode: string;
  uaSymbol: string;
  strike: number;
  endDate: string;
  contractSize: number;
};

type OptionWatchResponse = {
  instrumentOptMarketWatch: Array<Record<string, unknown>>;
};

export function parseOptionMarketWatch(raw: string): OptionWatchRow[] {
  const data = parseTsetmcJson<OptionWatchResponse>(raw);
  const rows = data.instrumentOptMarketWatch;
  if (!Array.isArray(rows)) {
    throw new Error("missing instrumentOptMarketWatch");
  }
  return rows.map((row) => ({
    insCodeC: asInsCode(row.insCode_C),
    insCodeP: asInsCode(row.insCode_P),
    uaInsCode: asInsCode(row.uaInsCode),
    uaSymbol: optionalString(row.lval30_UA) ?? "",
    strike: requireNumber(row, "strikePrice"),
    endDate: String(row.endDate ?? ""),
    contractSize: requireNumber(row, "contractSize"),
  }));
}

export function isOptionCandidate(row: RawDayInstrument): boolean {
  return (
    row.name.startsWith("اختيار") ||
    row.instrumentID.startsWith("IRO9") ||
    row.instrumentID.startsWith("IROF")
  );
}

export function parseInstrumentsHistoryInDay(raw: string): RawDayInstrument[] {
  const data = parseTsetmcJson<HistoryInDayResponse>(raw);
  const rows = data.closingPriceDailyHistoryWithInstDetails;
  if (!Array.isArray(rows)) {
    throw new Error("missing closingPriceDailyHistoryWithInstDetails");
  }
  return rows.map((row) => ({
    insCode: asInsCode(row.insCode),
    symbol: optionalString(row.lVal18AFC) ?? "",
    name: optionalString(row.lVal30) ?? "",
    instrumentID: optionalString(row.instrumentID) ?? "",
    tradeCount: requireNumber(row, "zTotTran"),
  }));
}
