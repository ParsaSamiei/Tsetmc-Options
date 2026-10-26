/** Verified TSETMC CDN helpers. Endpoints and fields: `docs/api-findings.md`. */

export const TSETMC_CDN = "https://cdn.tsetmc.com";

export const TSETMC_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
  Referer: "https://main.tsetmc.com/",
} as const;

export function tsetmcUrl(path: string, base = TSETMC_CDN): string {
  return `${base.replace(/\/$/, "")}${path}`;
}

export function tradeHistoryUrl(
  insCode: string,
  yyyymmdd: string,
  base?: string,
): string {
  return tsetmcUrl(
    `/api/Trade/GetTradeHistory/${insCode}/${yyyymmdd}/false`,
    base,
  );
}

export function instrumentInfoUrl(insCode: string, base?: string): string {
  return tsetmcUrl(`/api/Instrument/GetInstrumentInfo/${insCode}`, base);
}

export function instrumentSearchUrl(query: string, base?: string): string {
  return tsetmcUrl(
    `/api/Instrument/GetInstrumentSearch/${encodeURIComponent(query)}`,
    base,
  );
}

export function closingPriceDailyListUrl(
  insCode: string,
  top = 0,
  base?: string,
): string {
  return tsetmcUrl(
    `/api/ClosingPrice/GetClosingPriceDailyList/${insCode}/${top}`,
    base,
  );
}

export function closingPriceDailyUrl(
  insCode: string,
  yyyymmdd: string,
  base?: string,
): string {
  return tsetmcUrl(
    `/api/ClosingPrice/GetClosingPriceDaily/${insCode}/${yyyymmdd}`,
    base,
  );
}

export function instrumentsHistoryInDayUrl(
  yyyymmdd: string,
  base?: string,
): string {
  // Path spelling is the live API's (missing 'u' in Instruments).
  return tsetmcUrl(
    `/api/ClosingPrice/GetInstrmentsHistoryInDay/${yyyymmdd}`,
    base,
  );
}

export function optionMarketWatchUrl(param = "1", base?: string): string {
  return tsetmcUrl(
    `/api/Instrument/GetInstrumentOptionMarketWatch/${param}`,
    base,
  );
}

/**
 * JSON.parse would round 17-digit insCodes. Quote them before parsing.
 * Already-quoted string ids are left unchanged.
 */
export function quoteWideIntegerIds(raw: string): string {
  return raw.replace(
    /"(insCode(?:[2-4]|_[CP])?|uaInsCode)"\s*:\s*(-?\d+)/g,
    '"$1":"$2"',
  );
}

export function parseTsetmcJson<T>(raw: string): T {
  return JSON.parse(quoteWideIntegerIds(raw)) as T;
}
