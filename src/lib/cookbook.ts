import { fa } from "@/lib/fa";
import type { DocFile } from "@/lib/docsLibrary";

/**
 * The catalogue behind `/cookbook`: one entry per route handler under `src/app/api/`, with the
 * parameter kinds the try-it panel needs to build a request.
 *
 * The Persian label for every entry lives in `fa.cookbook.endpoints`, and because that object is
 * `as const`, indexing it with a slug that has no Persian text is a compile error. `cookbook.test.ts`
 * closes the other half: a route handler with no catalogue entry fails the test.
 */

export type CookbookGroup = keyof typeof fa.cookbook.groups;
export type EndpointSlug = keyof typeof fa.cookbook.endpoints;

/** How the panel renders one parameter. */
export type ParamKind =
  | "text"
  | "number"
  | "date"
  | "datetime"
  | "enum"
  | "boolean"
  | "instrument"
  | "underlying";

export type ParamSpec = {
  name: string;
  kind: ParamKind;
  /** `path` fills the `{id}` segment, `query` goes in the search string */
  where: "path" | "query";
  required?: boolean;
  /** what the server defaults to, printed next to the label */
  default?: string;
  options?: readonly string[];
  /** what the panel pre-fills: a real value that keeps the first answer small */
  sample?: string;
};

/** Body fields, used by the two write endpoints — which are shown, never run. */
export type BodySpec = {
  name: string;
  kind: "text" | "number" | "boolean" | "date" | "list";
  required?: boolean;
  options?: readonly string[];
  /** what the panel pre-fills: a real value that keeps the first answer small */
  sample?: string;
};

export type EndpointSpec = {
  slug: EndpointSlug;
  method: "GET" | "POST";
  /** route template with `{id}` for the internal instrument id */
  path: string;
  group: CookbookGroup;
  /** only GETs run from the page; a POST would move the queue or the worker */
  runnable: boolean;
  params: ParamSpec[];
  body?: BodySpec[];
  /** a small honest answer, as JSON — what the fields are called */
  shape: string;
  related: EndpointSlug[];
  /** documents that explain the numbers behind this endpoint */
  docs: DocFileSpec[];
};

export type DocFileSpec = { file: DocFile; label: string };

/** `fa.docs.titles` is keyed by file name, so a typo here is a compile error. */
const DOC = (file: DocFile): DocFileSpec => ({
  file,
  label: fa.docs.titles[file],
});

export const ENDPOINTS: EndpointSpec[] = [
  {
    slug: "health",
    method: "GET",
    path: "/api/health",
    group: "catalog",
    runnable: true,
    params: [],
    shape: `{
  "ok": true,
  "db": true
}`,
    related: ["crawlStatus", "qualitySummary"],
    docs: [DOC("07-backend-api.md")],
  },
  {
    slug: "underlyings",
    method: "GET",
    path: "/api/underlyings",
    group: "catalog",
    runnable: true,
    params: [],
    shape: `{
  "rows": [
    {
      "id": 1,
      "insCode": "…",
      "symbol": "A",
      "name": "…",
      "contracts": 240,
      "contractsWithTicks": 180
    }
  ]
}`,
    related: ["instruments", "chain", "stream"],
    docs: [DOC("07-backend-api.md"), DOC("02-tsetmc-api.md")],
  },
  {
    slug: "instruments",
    method: "GET",
    path: "/api/instruments",
    group: "catalog",
    runnable: true,
    params: [
      { name: "insCode", kind: "text", where: "query" },
      { name: "underlying", kind: "underlying", where: "query" },
      {
        name: "type",
        kind: "enum",
        where: "query",
        options: ["CALL", "PUT"],
      },
      { name: "q", kind: "text", where: "query" },
      { name: "hasTicks", kind: "boolean", where: "query" },
      {
        name: "expiryState",
        kind: "enum",
        where: "query",
        options: ["active", "expired"],
      },
      {
        name: "sort",
        kind: "enum",
        where: "query",
        options: ["symbol", "expiryAsc", "expiryDesc"],
      },
      { name: "expiryFrom", kind: "date", where: "query" },
      { name: "expiryTo", kind: "date", where: "query" },
      { name: "strikeMin", kind: "number", where: "query" },
      { name: "strikeMax", kind: "number", where: "query" },
      { name: "page", kind: "number", where: "query", default: "1" },
      {
        name: "pageSize",
        kind: "number",
        where: "query",
        default: "50",
        sample: "10",
      },
    ],
    shape: `{
  "rows": [
    {
      "id": 1234,
      "insCode": "…",
      "symbol": "آ…",
      "optionType": "CALL",
      "strike": 120000,
      "expiry": "2025-06-21T00:00:00.000Z",
      "underlyingSymbol": "A",
      "firstTradeDay": "2025-01-05T00:00:00.000Z",
      "lastTradeDay": "2025-06-20T00:00:00.000Z",
      "tickDays": 40,
      "ticksTotal": 118
    }
  ],
  "total": 4210,
  "page": 1,
  "pageSize": 50,
  "pages": 85
}`,
    related: ["instrument", "underlyings", "chain"],
    docs: [DOC("07-backend-api.md"), DOC("05-crawler.md")],
  },
  {
    slug: "instrument",
    method: "GET",
    path: "/api/instruments/{id}",
    group: "catalog",
    runnable: true,
    params: [
      {
        name: "id",
        kind: "instrument",
        where: "path",
        required: true,
      },
    ],
    shape: `{
  "id": 1234,
  "insCode": "…",
  "symbol": "آ…",
  "name": "…",
  "optionType": "CALL",
  "strike": 120000,
  "expiry": "2025-06-21T00:00:00.000Z",
  "underlyingSymbol": "A",
  "contractSize": 1000,
  "typeCode": "…",
  "tickDays": 40,
  "ticksTotal": 118,
  "dailyDays": 120,
  "qualityDays": 40
}`,
    related: ["daily", "days", "qualityInstrument"],
    docs: [DOC("07-backend-api.md"), DOC("04-database-schema.md")],
  },
  {
    slug: "daily",
    method: "GET",
    path: "/api/instruments/{id}/daily",
    group: "ticks",
    runnable: true,
    params: [
      { name: "id", kind: "instrument", where: "path", required: true },
      { name: "from", kind: "date", where: "query" },
      { name: "to", kind: "date", where: "query" },
    ],
    shape: `{
  "rows": [
    {
      "date": "2025-06-20T00:00:00.000Z",
      "priceFirst": 9000,
      "priceLast": 9500,
      "priceClose": 9300,
      "priceHigh": 9800,
      "priceLow": 8900,
      "volume": 12000,
      "tradeCount": 17
    }
  ],
  "total": 120
}`,
    related: ["ticks", "qualityInstrument", "candles"],
    docs: [DOC("07-backend-api.md"), DOC("06-cleaning-quality.md")],
  },
  {
    slug: "days",
    method: "GET",
    path: "/api/instruments/{id}/days",
    group: "ticks",
    runnable: true,
    params: [{ name: "id", kind: "instrument", where: "path", required: true }],
    shape: `{
  "rows": [
    { "date": "2025-06-20", "ticks": 14, "qualityStatus": "OK" }
  ],
  "total": 40
}`,
    related: ["ticks", "instrument"],
    docs: [DOC("07-backend-api.md"), DOC("06-cleaning-quality.md")],
  },
  {
    slug: "ticks",
    method: "GET",
    path: "/api/instruments/{id}/ticks",
    group: "ticks",
    runnable: true,
    params: [
      { name: "id", kind: "instrument", where: "path", required: true },
      { name: "date", kind: "date", where: "query", required: true },
      {
        name: "limit",
        kind: "number",
        where: "query",
        default: "1000",
        sample: "25",
      },
      {
        name: "order",
        kind: "enum",
        where: "query",
        options: ["asc", "desc"],
        default: "asc",
      },
      { name: "cursor", kind: "text", where: "query" },
    ],
    shape: `{
  "date": "2025-06-20",
  "order": "asc",
  "rows": [
    {
      "instrumentId": 1234,
      "ts": "2025-06-20T07:14:32.000Z",
      "seq": 3,
      "price": 9500,
      "volume": 1000,
      "tranNo": 412
    }
  ],
  "nextCursor": "eyJ0cyI6IiIsImluc3RydW1lbnRJZCI6MSwic2VxIjoxfQ",
  "returned": 14
}`,
    related: ["days", "candles", "stream"],
    docs: [DOC("07-backend-api.md"), DOC("04-database-schema.md")],
  },
  {
    slug: "candles",
    method: "GET",
    path: "/api/instruments/{id}/candles",
    group: "ticks",
    runnable: true,
    params: [
      { name: "id", kind: "instrument", where: "path", required: true },
      {
        name: "tf",
        kind: "enum",
        where: "query",
        required: true,
        options: ["M1", "M5", "M15", "H1"],
      },
      { name: "from", kind: "date", where: "query" },
      { name: "to", kind: "date", where: "query" },
      {
        name: "limit",
        kind: "number",
        where: "query",
        default: "5000",
        sample: "120",
      },
    ],
    shape: `{
  "timeframe": "M5",
  "rows": [
    {
      "ts": "2025-06-20T07:15:00.000Z",
      "open": 9000,
      "high": 9600,
      "low": 9000,
      "close": 9500,
      "volume": 3000
    }
  ],
  "returned": 48,
  "truncated": false
}`,
    related: ["ticks", "daily"],
    docs: [DOC("07-backend-api.md"), DOC("08-frontend.md")],
  },
  {
    slug: "lastPrice",
    method: "GET",
    path: "/api/instruments/{id}/last-price",
    group: "ticks",
    runnable: true,
    params: [
      { name: "id", kind: "instrument", where: "path", required: true },
      { name: "at", kind: "datetime", where: "query", required: true },
    ],
    shape: `{
  "instrumentId": 1234,
  "at": "2025-06-20T07:30:00.000Z",
  "price": 9500,
  "ts": "2025-06-20T07:14:32.000Z",
  "seq": 3,
  "note": "last traded premium, not a bid/ask"
}`,
    related: ["ticks", "chain"],
    docs: [DOC("07-backend-api.md"), DOC("08-frontend.md")],
  },
  {
    slug: "chain",
    method: "GET",
    path: "/api/chain",
    group: "analytics",
    runnable: true,
    params: [
      {
        name: "underlying",
        kind: "underlying",
        where: "query",
        required: true,
      },
      { name: "expiry", kind: "date", where: "query", required: true },
      { name: "at", kind: "datetime", where: "query", required: true },
    ],
    shape: `{
  "underlying": { "id": 1, "symbol": "A", "insCode": "…" },
  "expiry": "2025-06-21",
  "at": "2025-06-20T07:30:00.000Z",
  "rows": [
    {
      "strike": 120000,
      "call": { "instrumentId": 1234, "symbol": "آ…", "insCode": "…", "price": 9500, "ts": "…" },
      "put": null
    }
  ],
  "total": 42
}`,
    related: ["lastPrice", "instruments", "underlyings"],
    docs: [DOC("07-backend-api.md"), DOC("08-frontend.md")],
  },
  {
    slug: "stream",
    method: "GET",
    path: "/api/stream",
    group: "analytics",
    runnable: true,
    params: [
      {
        name: "underlying",
        kind: "underlying",
        where: "query",
        required: true,
      },
      { name: "date", kind: "date", where: "query", required: true },
      {
        name: "limit",
        kind: "number",
        where: "query",
        default: "1000",
        sample: "25",
      },
      { name: "cursor", kind: "text", where: "query" },
    ],
    shape: `{
  "underlying": "A",
  "date": "2025-06-20",
  "rows": [
    {
      "instrumentId": 1234,
      "ts": "2025-06-20T07:14:32.000Z",
      "seq": 3,
      "price": 9500,
      "volume": 1000,
      "tranNo": 412
    }
  ],
  "nextCursor": null,
  "returned": 260
}`,
    related: ["ticks", "chain", "underlyings"],
    docs: [DOC("07-backend-api.md"), DOC("08-frontend.md")],
  },
  {
    slug: "qualitySummary",
    method: "GET",
    path: "/api/quality/summary",
    group: "quality",
    runnable: true,
    params: [],
    shape: `{
  "generatedAt": "2025-06-21T04:00:00.000Z",
  "scope": { "from": "2024-03-20" },
  "statusDays": { "OK": 900, "MISMATCH": 12 },
  "reportRows": 100000,
  "tradingDays": 620,
  "tradingDaysWithRaw": 610,
  "dayCoverageRatio": 0.984,
  "ticksTotal": 4200000,
  "comparedDays": 590,
  "daysAtOrAbove98": 560,
  "excellentRatio": 0.949,
  "rejectedRate": 0.011,
  "rejectedByReason": { "PRICE_OUT_OF_RANGE": 12 },
  "coverageByJalaliYear": [
    { "jalaliYear": 1403, "tradedContractDays": 90000, "crawledContractDays": 88000 }
  ],
  "checks": [
    { "name": "day-coverage", "level": "PASS", "target": 0.9, "actual": 0.984, "passed": true }
  ]
}`,
    related: ["gaps", "qualityInstrument", "crawlCoverage"],
    docs: [DOC("06-cleaning-quality.md"), DOC("measurements.md")],
  },
  {
    slug: "qualityInstrument",
    method: "GET",
    path: "/api/quality/instruments/{id}",
    group: "quality",
    runnable: true,
    params: [
      { name: "id", kind: "instrument", where: "path", required: true },
      { name: "from", kind: "date", where: "query" },
      { name: "to", kind: "date", where: "query" },
    ],
    shape: `{
  "rows": [
    {
      "date": "2025-06-20",
      "status": "OK",
      "ticksParsed": 14,
      "ticksRejected": 0,
      "dailyTradeCount": 14,
      "matchRatio": 1,
      "rejected": {},
      "notes": []
    }
  ],
  "total": 40
}`,
    related: ["daily", "days", "gaps"],
    docs: [DOC("06-cleaning-quality.md"), DOC("07-backend-api.md")],
  },
  {
    slug: "gaps",
    method: "GET",
    path: "/api/quality/gaps",
    group: "quality",
    runnable: true,
    params: [
      {
        name: "status",
        kind: "enum",
        where: "query",
        options: ["OK", "MISMATCH", "MISSING_RAW", "NO_DAILY", "PARSE_ERROR"],
      },
      { name: "page", kind: "number", where: "query", default: "1" },
      {
        name: "pageSize",
        kind: "number",
        where: "query",
        default: "50",
        sample: "10",
      },
    ],
    shape: `{
  "rows": [
    {
      "instrumentId": 1234,
      "symbol": "آ…",
      "insCode": "…",
      "date": "2025-06-20",
      "status": "MISSING_RAW",
      "ticksParsed": 0,
      "ticksRejected": 0,
      "dailyTradeCount": 3,
      "matchRatio": null,
      "notes": "NO_RAW_FILE"
    }
  ],
  "total": 120,
  "page": 1,
  "pageSize": 50,
  "pages": 3
}`,
    related: ["qualitySummary", "crawlCoverage", "daily"],
    docs: [DOC("06-cleaning-quality.md")],
  },
  {
    slug: "crawlStatus",
    method: "GET",
    path: "/api/crawl/status",
    group: "crawl",
    runnable: true,
    params: [],
    shape: `{
  "control": {
    "desiredState": "RUNNING",
    "workerState": "WORKING",
    "currentJobKey": "TICKS:…:20250620",
    "heartbeatAt": "2025-06-21T06:12:03.000Z",
    "workerAlive": true,
    "blocked": false,
    "blockedReason": null,
    "kinds": ["DISCOVER_DAY", "DAILY_HISTORY", "INSTRUMENT_INFO", "TICKS"]
  },
  "queue": [{ "kind": "TICKS", "status": "PENDING", "count": 430 }],
  "pending": 430,
  "rate": {
    "requestsPerMinute": 5.8,
    "avgBytesPerResponse": 18240,
    "etaHours": 1.2,
    "lastRequestAt": "2025-06-21T06:12:01.000Z",
    "windowSize": 60
  },
  "schedule": { "raw": "08:00-21:00", "windows": ["08:00-21:00"], "marketHoursBlackout": "09:00-12:30" },
  "disk": { "dir": "/data", "freeGb": 42.1, "minFreeGb": 10 },
  "recentFailures": [],
  "guard": { "tehranMarketHours": false, "tehranNow": "2025-06-21 09:42:03" }
}`,
    related: ["crawlCoverage", "crawlControl", "crawlEnqueue"],
    docs: [DOC("05-crawler.md"), DOC("07-backend-api.md")],
  },
  {
    slug: "crawlCoverage",
    method: "GET",
    path: "/api/crawl/coverage",
    group: "crawl",
    runnable: true,
    params: [
      { name: "days", kind: "number", where: "query", default: "30" },
      { name: "from", kind: "date", where: "query" },
      { name: "to", kind: "date", where: "query" },
    ],
    shape: `{
  "days": [
    { "day": "2025-06-20", "expected": 240, "raw": 231, "cleaned": 231, "pending": 0 }
  ],
  "totals": {
    "tradedDays": 620,
    "crawledDays": 610,
    "rawFiles": 148000,
    "contractDaysExpected": 150000,
    "contractDaysMissing": 2000,
    "pendingJobs": 430
  },
  "window": { "from": "2025-05-22", "to": "2025-06-20", "limit": 30 },
  "earliestDay": "2022-08-22",
  "latestDay": "2025-06-20"
}`,
    related: ["crawlStatus", "gaps", "crawlEnqueue"],
    docs: [DOC("05-crawler.md"), DOC("06-cleaning-quality.md")],
  },
  {
    slug: "crawlControl",
    method: "POST",
    path: "/api/crawl/control",
    group: "crawl",
    runnable: false,
    params: [],
    body: [
      {
        name: "action",
        kind: "text",
        required: true,
        options: ["start", "pause", "clear-block"],
        sample: "start",
      },
      { name: "confirm", kind: "boolean" },
    ],
    shape: `{
  "desiredState": "PAUSED",
  "blocked": false,
  "blockedReason": null,
  "workerState": "PAUSED",
  "kinds": ["DISCOVER_DAY", "DAILY_HISTORY", "INSTRUMENT_INFO", "TICKS"],
  "note": "this only writes the control row; the worker process picks it up"
}`,
    related: ["crawlStatus", "crawlEnqueue"],
    docs: [DOC("05-crawler.md"), DOC("07-backend-api.md")],
  },
  {
    slug: "crawlEnqueue",
    method: "POST",
    path: "/api/crawl/enqueue",
    group: "crawl",
    runnable: false,
    params: [],
    body: [
      {
        name: "kinds",
        kind: "list",
        required: true,
        options: ["DISCOVER_DAY", "DAILY_HISTORY", "TICKS"],
        sample: "DISCOVER_DAY,DAILY_HISTORY,TICKS",
      },
      {
        name: "days",
        kind: "number",
        sample: "2",
      },
      { name: "from", kind: "date" },
      { name: "to", kind: "date" },
      { name: "confirm", kind: "boolean" },
    ],
    shape: `{
  "preview": true,
  "range": { "from": "2025-06-05", "to": "2025-06-20" },
  "counts": { "DISCOVER_DAY": 12, "DAILY_HISTORY": 12, "TICKS": 2880 },
  "total": 2904,
  "eta": 8.5,
  "pending": 430
}`,
    related: ["crawlStatus", "crawlCoverage"],
    docs: [DOC("05-crawler.md"), DOC("05-crawler.md")],
  },
];

export const GROUPS: { key: CookbookGroup; label: string }[] = (
  ["catalog", "ticks", "analytics", "quality", "crawl"] as CookbookGroup[]
).map((key) => ({ key, label: fa.cookbook.groups[key] }));

export function endpoint(slug: string): EndpointSpec | undefined {
  return ENDPOINTS.find((candidate) => candidate.slug === slug);
}

export function endpointsOf(group: CookbookGroup): EndpointSpec[] {
  return ENDPOINTS.filter((candidate) => candidate.group === group);
}

export type Values = Record<string, string>;

/** A value counts when it is not blank; defaults are only what the server assumes. */
function used(value: string | undefined): boolean {
  return (value ?? "").trim().length > 0;
}

/**
 * `{id}` is the internal id. When it is still empty the placeholder stays readable in the URL
 * instead of becoming `%7Bid%7D`, so the panel shows what is missing rather than a broken path.
 */
export function buildPath(spec: EndpointSpec, values: Values): string {
  const raw = (values.id ?? "").trim();
  return spec.path.replace(/\{id\}/g, raw ? encodeURIComponent(raw) : "{id}");
}

/** Query parameters in catalogue order — the same order the table on the page lists them. */
export function buildQuery(spec: EndpointSpec, values: Values): string {
  const pairs: string[] = [];
  for (const param of spec.params) {
    if (param.where !== "query" || !used(values[param.name])) continue;
    pairs.push(
      `${encodeURIComponent(param.name)}=${encodeURIComponent(values[param.name]!.trim())}`,
    );
  }
  return pairs.join("&");
}

export function requestUrl(
  spec: EndpointSpec,
  values: Values,
  origin: string,
): string {
  const path = buildPath(spec, values);
  const query = buildQuery(spec, values);
  return `${origin}${path}${query ? `?${query}` : ""}`;
}

/** The JSON a POST would send, field order straight from the catalogue. */
export function buildBody(spec: EndpointSpec, values: Values): string {
  const body: Record<string, unknown> = {};
  for (const field of spec.body ?? []) {
    const raw = (values[field.name] ?? "").trim();
    if (!used(raw)) continue;
    if (field.kind === "list") {
      body[field.name] = raw
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    } else if (field.kind === "number") {
      body[field.name] = Number(raw);
    } else if (field.kind === "boolean") {
      body[field.name] = raw === "true";
    } else {
      body[field.name] = raw;
    }
  }
  return JSON.stringify(body, null, 2);
}

/** Copy-pasteable from any terminal — the same request the panel would send. */
export function curlCommand(
  spec: EndpointSpec,
  values: Values,
  origin: string,
): string {
  const url = requestUrl(spec, values, origin);
  if (spec.method === "GET") return `curl '${url}'`;
  const body = buildBody(spec, values).replace(/\n/g, "\n  ");
  return [
    `curl -X POST '${url}' \\`,
    `  -H 'content-type: application/json' \\`,
    `  --data '${body}'`,
  ].join("\n");
}

/** What the panel starts with, before it asks the live data for a real instrument. */
export function initialValues(spec: EndpointSpec): Values {
  const values: Values = {};
  for (const param of spec.params) {
    if (param.sample) values[param.name] = param.sample;
  }
  for (const field of spec.body ?? []) {
    if (field.sample) values[field.name] = field.sample;
  }
  return values;
}

/**
 * The Persian label of one parameter or body field. The catalogue and `fa.cookbook.endpoints` are
 * checked against each other by `cookbook.test.ts`, which is why the lookup can be this blunt.
 */
export type FieldLabel = { label: string; hint: string };

export function paramLabels(slug: EndpointSlug): Record<string, FieldLabel> {
  return fa.cookbook.endpoints[slug].params as unknown as Record<
    string,
    FieldLabel
  >;
}

export function bodyLabels(
  slug: EndpointSlug,
): Record<string, FieldLabel> | undefined {
  return (
    fa.cookbook.endpoints[slug] as unknown as {
      body?: Record<string, FieldLabel>;
    }
  ).body;
}

/* --------------------------------------------------------------- recipes -- */

/**
 * A recipe is a real question and the endpoints that answer it in order. The prose lives in
 * `fa.cookbook.recipeList`; `steps.length` must match `slugs.length`, which the test checks.
 */
export type RecipeSlug = keyof typeof fa.cookbook.recipeList;

export type Recipe = {
  slug: RecipeSlug;
  slugs: EndpointSlug[];
};

export const RECIPES: Recipe[] = [
  {
    slug: "find",
    slugs: ["instruments", "instrument", "days", "ticks"],
  },
  { slug: "range", slugs: ["instruments", "days", "candles"] },
  {
    slug: "chain",
    slugs: ["underlyings", "instruments", "chain"],
  },
  { slug: "past", slugs: ["instruments", "days", "lastPrice"] },
  { slug: "quality", slugs: ["qualitySummary", "gaps", "daily"] },
  { slug: "crawl", slugs: ["crawlCoverage", "crawlStatus", "crawlEnqueue"] },
];

export function recipe(slug: string): Recipe | undefined {
  return RECIPES.find((candidate) => candidate.slug === slug);
}

export const recipeText = (slug: RecipeSlug) => fa.cookbook.recipeList[slug];
