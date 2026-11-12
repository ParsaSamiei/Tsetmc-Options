# TSETMC API — Knowledge Status and Discovery Protocol

**Rule #1: never guess.** This doc separates what is verified from what is unknown. The AI keeps it
(and `docs/api-findings.md`) updated as it learns. Every verified fact must be backed by a real
response saved in `fixtures/`.

## Status table

Verified 18 Oct 2026. Field tables and fixtures: `docs/api-findings.md`. `{BASE}` is `https://cdn.tsetmc.com`.

| Purpose                                    | Endpoint                                                            | Status                                       |
| ------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------- |
| Ticks of one instrument on one day         | `GET {BASE}/api/Trade/GetTradeHistory/{insCode}/{yyyymmdd}/false`   | **VERIFIED**                                 |
| Instruments that have a row on a given day | `GET {BASE}/api/ClosingPrice/GetInstrmentsHistoryInDay/{yyyymmdd}`  | **VERIFIED** (path spelling is `Instrments`) |
| Instrument identity / details              | `GET {BASE}/api/Instrument/GetInstrumentInfo/{insCode}`             | **VERIFIED**                                 |
| Daily history of one instrument            | `GET {BASE}/api/ClosingPrice/GetClosingPriceDailyList/{insCode}/0`  | **VERIFIED**                                 |
| Options watch list / symbol search         | `GetInstrumentOptionMarketWatch/1` and `GetInstrumentSearch/{text}` | **VERIFIED** (active/current only)           |

Notes on the verified tick endpoint:

- The base host is **`https://cdn.tsetmc.com`**.
- The meaning of the trailing `false` path segment is unknown. Keep it as `false`; do not change it.
- Date format in the URL: `yyyymmdd`, **Gregorian** (example: `20240706`).
- A plain GET with **browser-like headers** returned HTTP 200 (`User-Agent`, `Accept`,
  `Accept-Language`, `Referer: https://main.tsetmc.com/` or similar). Keep headers in config.
- Response is JSON; the list is under key **`tradeHistory`**.
- Trades arrive **newest first**; the cleaner must sort ascending.
- `hEven` is an **integer** HHMMSS without zero padding for early hours: `104045` = 10:40:45,
  `90005` = 09:00:05. `dEven` is an integer `yyyymmdd`.
- Known fields (verified): `hEven`, `pTran` (price), `qTitTran` (volume/quantity).
- Additional fields in the live payload: `nTran` (day sequence, 1 = first trade), `canceled`
  (always `0` in samples), plus unused `qTitNgJ` / `iSensVarP` / … `insCode` and `dEven` in the
  row are `null`/`0`; take them from the URL.

Verified sample (one contract, 2024-07-06, status 200, 784 bytes, 4 trades):

| hEven  | pTran | qTitTran |
| ------ | ----- | -------- |
| 104045 | 12    | 1        |
| 104041 | 98    | 1        |
| 100621 | 100   | 3        |
| 100517 | 100   | 6        |

Note the price jump 98 → 12 between 10:40:41 and 10:40:45. It may be a real option trade or a data
oddity. **Examine it in Step 1; do not assume it is an error and do not "fix" it.** Also note there
is a 34-minute gap between 10:06:21 and 10:40:41 with no trades; this is normal for illiquid options.

Step 1 re-tested several days and contracts (including an empty list, a 1402 day, and 275 trades in
one call). See `docs/api-findings.md`. The 2024-07-06 price jump was not re-fetched; still do not
“fix” jumps.

## Hypotheses from memory (resolved)

All four starting URLs returned JSON on `cdn.tsetmc.com` (see `docs/api-findings.md`). Extra verified
paths: `GetInstrmentsHistoryInDay/{yyyymmdd}` (discovery, including 1402 expired names) and
`GetInstrumentOptionMarketWatch/1` (active pairs + `uaInsCode` + strike + Gregorian expiry).
`GetInstrumentIdentity/{insCode}` returns `insCode: "0"` — do not use it as the registry source.

## Discovery protocol (Step 1 in the roadmap)

Goal (done): identify the three previously UNKNOWN endpoints and describe all fields.

**Network note:** `tsetmc.com` is reachable directly from the Mac, and a VPN can be used too.

**Plan A — curl probing.** In Mode A (agent with a shell) the AI runs the curl commands itself. In
Mode B (chat only) the AI writes `scripts/probe.sh`, the human runs it and pastes the output back.

1. Reproduce the verified call for one known option insCode and day. Save to `fixtures/`.
2. Probe the hypotheses above, **one request each**, with the same headers and ≥1 second apart.
   Total probing budget for this step: **under ~100 requests**. This is not a crawl.
3. For each working endpoint, save 2–3 real responses (different days/contracts, one empty day).
4. Try to find how to list "all instruments traded on a day" (course idea: for each trading day
   since 1402, list every instrument that traded, keep the options). If no endpoint exists, report it
   to the human and fall back to Plan B or to symbol-search based discovery.

**Plan B — the human exports a HAR file** (if Plan A cannot find the endpoints):

1. Open `tsetmc.com` in Chrome/Safari with DevTools → Network tab → tick "Preserve log".
2. Visit: the options market watch page, one option's page (price history, instrument info), and a
   page that lists all traded instruments for a date.
3. Save all as HAR (right-click in Network → "Save all as HAR with content") and put it in
   `docs/har/` (gitignored if large).
4. The AI parses the HAR to list API URLs, methods, query shapes and response schemas, then repeats
   the Plan A verification for each candidate.

**Plan C** — ask the course TA/mentor: they said discovery ideas are welcome and they know the site.

Deliverable of Step 1: `docs/api-findings.md` containing, per endpoint: URL template, required
headers, parameters, a field table (name, type, meaning, verified-how), sample response file names,
quirks (ordering, empties, rate limiting behaviour), and the date range available.

## Recognising an option among instruments

Verified on the Step 1 fixtures (`src/lib/classify.ts`):

- Call: `yVal === "311"` or name starts with `اختيارخ` (Arabic Yeh).
- Put: `yVal === "312"` or name starts with `اختيارف`.
- Not an option: cash-market samples used `yVal` `300` (stock) and `305` (ETF), `flow` 1, `contractSize` 0.
- Strike and Jalali expiry sit in `lVal30` (`اختيارخ اهرم-28000-1405/07/29`). Compact dates like `14050511` and two-digit years like `05/09/04` also appear.
- Full `yVal` enum is still incomplete.

Rules:

- Write the classifier as a small, tested pure function with fixtures of real option and non-option
  instruments.
- Store the evidence used (type code, name) with each instrument so misclassification can be audited.
- Report counts: instruments seen, classified as option, unclassified.

## Request headers and politeness

- Send a normal browser-like `User-Agent`, `Accept: application/json`, `Accept-Language`, and a
  `Referer` that matches the site. Do not fake cookies or sessions.
- **8 requests/second max** (measured live ceiling, 2026-11-12; owner sign-off raised the original
  ~2 req/s cap), default 6 req/s (`REQUEST_DELAY_MS=167`), sequential, with a configurable pause.
  Heavy crawling outside 09:00–12:30 Asia/Tehran. See `05-crawler.md` and `api-findings.md`.
- If a response is not JSON (HTML, captcha) or the status is 403/429: stop (circuit breaker).
- Log every non-200 and every unexpected shape.

## Things to confirm explicitly (checklist for `docs/api-findings.md`)

- [x] Base host and required headers (`cdn.tsetmc.com`, browser UA + Referer)
- [x] Tick response complete in one call up to 275 trades; **unresolved** for much larger days
- [x] Day with no trades: `{"tradeHistory":[]}`; occasional empty HTTP 500
- [x] `canceled` flag present and non-zero on liquid days; its rows are excluded from the daily
      trade count (see `api-findings.md`); `nTran` is the sequence number
- [x] Time resolution is seconds; same-second trades ordered by `nTran`
- [x] Ticks exist for a 1402 sample day (2023-06-14)
- [x] Daily-history fields: first, last, close, high, low, volume, trade count, value
- [x] Daily `zTotTran` matched tick count on 5 sampled days (not yet 98% of the corpus)
- [x] Expired contracts: walk `GetInstrmentsHistoryInDay` from 1402
- [x] Underlying: option-watch `uaInsCode` when listed; else parse `lVal30` / `lVal18`
- [x] Non-zero `canceled` rows — exist, and the daily `tradeCount` excludes them; the cleaner drops them
- [ ] Tick truncation on very liquid days
- [x] Option-watch listed 18; union with 20261017 discover is 26 (course said 25; documented in `api-findings.md`)
- [ ] Full `yVal` enum (`311` call, `312` put, `300` stock, `305` ETF seen)
