# API findings

Probed from this Mac on **18 Oct 2026** (after Tehran 12:30). Sequential GETs, browser-like headers, ≥1.2 s between requests. Host that actually serves JSON: **`https://cdn.tsetmc.com`**. `main.tsetmc.com` is the HTML app (used only as `Referer`).

Headers used on every call:

```
User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36
Accept: application/json, text/plain, */*
Accept-Language: fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7
Referer: https://main.tsetmc.com/
```

No cookies. Responses are JSON objects with one camelCase key. The crawler must save the **raw body** (including empty `500`s) before parsing.

**JavaScript hazard:** `GetInstrmentsHistoryInDay` emits `insCode` as a JSON **number**. Some values are 17 digits, above `Number.MAX_SAFE_INTEGER`. `JSON.parse` rounds them. Quote those fields as strings before parsing (`src/lib/tsetmc.ts`). `GetInstrumentInfo` and option-watch already send `insCode` as strings.

## Rate limiting (measured)

**The live ceiling is at least 8 req/s; the crawler runs at 6 req/s (`REQUEST_DELAY_MS=167`) with one step of margin.** The original ~2 req/s cap was raised with explicit owner sign-off on 2026-11-12 after the ramp experiment below. The env floor is 125 ms (8 req/s); do not go below it — above 8 req/s is untested, and a block trips the circuit breaker and stops the whole crawl until a human clears it.

**Ramp experiment, 2026-11-12 ~16:36–16:45 Tehran** (outside market hours, workers paused; 678 HTTP attempts over known-good tick URLs, crawler headers, block classification identical to `classifyHttpBody`, one retry on retryable errors):

| Level                       | Requests | Blocks (403/429/captcha) | Retryable (recovered) | Achieved | Latency p50 |
| --------------------------- | -------- | ------------------------ | --------------------- | -------- | ----------- |
| 2 req/s baseline            | 20       | 0                        | 1 timeout             | 2.0/s    | 44 ms       |
| 3 req/s                     | 30       | 0                        | 2 timeouts            | 3.0/s    | 34 ms       |
| 4 req/s                     | 30       | 0                        | 0                     | 4.0/s    | 36 ms       |
| 5 req/s                     | 30       | 0                        | 2 timeouts + 1×500    | 5.1/s    | 67 ms       |
| 6 req/s                     | 30       | 0                        | 0                     | 6.0/s    | 37 ms       |
| 8 req/s                     | 30       | 0                        | 0                     | 7.9/s    | 26 ms       |
| **8 req/s sustained ~60 s** | **480**  | **0**                    | 11 timeouts (2.2%)    | 7.9/s    | 27 ms       |
| 2 req/s re-check            | 10       | 0                        | 1 timeout             | 2.0/s    | 27 ms       |

No block signal at any level. Latency did not degrade with rate (8 req/s was faster than baseline), and the timeout rate at sustained 8 req/s (2.2%) was _below_ the 2 req/s baseline and the historical crawl (3.8%) — the stalls are random server flakes, not load-related. Raw bodies: `/tmp/tsetmc-rate-probe/` (diagnostic, not the crawl store).

**Historical evidence at the old 2 req/s** (`data/logs/crawl.jsonl`, 2026-10-27 → 10-31, 13,184 real HTTP attempts): zero 403/429/captcha, 505 retryable errors (3.8%) clustered in server-incident windows, all recovered on backoff, 0 jobs FAILED.

Two implementation facts that matter when reading the log:

- `createFetcher` spaces request **starts** ≥`REQUEST_DELAY_MS` apart. After a slow response the next request goes out immediately, so completion timestamps can be closer together while the server still sees the configured rate. There is no catch-up bursting.
- The real rate risk is **two workers at once** (host `npm run dev` worker + Docker `crawler` service): each is a separate client, so together they double the configured rate (12 req/s at the default). Run exactly one (see `05-crawler.md`).

## Endpoint index

| Purpose                                | URL                                                               | Status                                                             | Unwrap key                                |
| -------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------- |
| Ticks, one contract, one Gregorian day | `GET /api/Trade/GetTradeHistory/{insCode}/{yyyymmdd}/false`       | **verified**                                                       | `tradeHistory`                            |
| Instrument identity                    | `GET /api/Instrument/GetInstrumentInfo/{insCode}`                 | **verified**                                                       | `instrumentInfo`                          |
| Daily history of one instrument        | `GET /api/ClosingPrice/GetClosingPriceDailyList/{insCode}/0`      | **verified**                                                       | `closingPriceDaily`                       |
| Daily row for one day                  | `GET /api/ClosingPrice/GetClosingPriceDaily/{insCode}/{yyyymmdd}` | **verified**                                                       | `closingPriceDaily`                       |
| Instruments that had a row on a day    | `GET /api/ClosingPrice/GetInstrmentsHistoryInDay/{yyyymmdd}`      | **verified** (note the missing `u` in `Instrments`)                | `closingPriceDailyHistoryWithInstDetails` |
| Active option chain snapshot           | `GET /api/Instrument/GetInstrumentOptionMarketWatch/1`            | **verified** (today only, not expired)                             | `instrumentOptMarketWatch`                |
| Symbol search                          | `GET /api/Instrument/GetInstrumentSearch/{text}`                  | **verified** (optional; current matches)                           | `instrumentSearch`                        |
| Alternate identity                     | `GET /api/Instrument/GetInstrumentIdentity/{insCode}`             | **verified but unusable for insCode** (`insCode` comes back `"0"`) | `instrumentIdentity`                      |

Keep the trailing `/false` on trade history. Do not invent other values.

## 1. Trade history (ticks)

- **URL:** `/api/Trade/GetTradeHistory/{insCode}/{yyyymmdd}/false`
- **Date:** Gregorian `yyyymmdd` in the path.
- **Empty day:** HTTP 200 and `{"tradeHistory":[]}`. Seen on a session day with `zTotTran=0` (`20261003`) and on a Friday (`20261016`).
- **Flake:** the same empty day (`20261013`) once returned **HTTP 500 and a 0-byte body**, then 200 + empty list on retry. Treat empty 500 as retryable, not as a block.
- **Completeness in one call:** 3, 66, 92 and **275** trades each arrived in a single JSON array. No pagination parameter. Not yet tested on a day with thousands of option trades.
- **Order:** **newest first**. `nTran` is 1…N for that day; the first row has the largest `nTran`.
- **insCode / dEven in the row:** always `null` / `0`. Take them from the URL.
- **Time:** `hEven` integer HHMMSS, seconds only, not zero-padded (`93823` = 09:38:23). Same-second trades occur; `nTran` orders them.
- **cancelled:** field `canceled` (American spelling). All sampled rows are `0`. Meaning of non-zero is unverified (no example yet).

| Field                                                                          | Type in JSON   | Meaning                                | Verified how                                     |
| ------------------------------------------------------------------------------ | -------------- | -------------------------------------- | ------------------------------------------------ |
| `nTran`                                                                        | number         | trade sequence on that day (1 = first) | 20261017: 3,2,1; 20261017 اهرم: 1…275 unique     |
| `hEven`                                                                        | number         | Tehran time HHMMSS                     | matches daily `hEven` of last trade              |
| `pTran`                                                                        | number (`.00`) | premium, rials                         | integer-valued in every sample                   |
| `qTitTran`                                                                     | number         | volume (contracts)                     | 20261017 volumes 5+10+10 = daily `qTotTran5J` 25 |
| `canceled`                                                                     | number         | cancel flag                            | always 0 in fixtures                             |
| `insCode`                                                                      | null           | unused                                 | fixture                                          |
| `dEven`                                                                        | 0              | unused                                 | fixture                                          |
| `qTitNgJ`, `iSensVarP`, `pPhSeaCotJ`, `pPbSeaCotJ`, `iAnuTran`, `xqVarPJDrPRf` | various        | **unknown**                            | present; not used                                |

**Match with daily trade count** (this is the Excellent-level quality check):

| Contract                        | Day                 | `zTotTran` | ticks in `tradeHistory` |
| ------------------------------- | ------------------- | ---------- | ----------------------- |
| ضهرم7054 `637801642303120`      | 20261017            | 3          | 3                       |
| same                            | 20260908            | 92         | 92                      |
| same                            | 20261003            | 0          | 0                       |
| اهرم call `45260140814147731`   | 20261017            | 275        | 275                     |
| اختيارخ وبملت `276693290486912` | **20230614 (1402)** | 66         | 66                      |

On these five days the counts match exactly. That does **not** yet prove 98% of days. Volume of ticks (`sum qTitTran`) matched daily `qTotTran5J` on the 3-trade day.

**Course 2024-07-06 sample** (price jump 98 → 12) was not re-fetched here; do not “correct” jumps.

Fixtures: `fixtures/raw/ticks-zharom-20261017.json`, `ticks-zharom-20261003-empty.json`, `ticks-zharom-20261013-empty.json`, `ticks-zharom-20261016-weekend.json`, `ticks-zharom-20260908.json`, `ticks-ahrom-20261017.json.gz`, `ticks-zmelat-20230614.json`.

## 2. Instrument info

- **URL:** `/api/Instrument/GetInstrumentInfo/{insCode}`
- Use this, not `GetInstrumentIdentity` (identity repeats most fields but sets `insCode` to `"0"`).

| Field                    | Example (call ضهرم)           | Example (put طهرم)            | Example (شپنا)       | Example (اهرم ETF)           | Meaning                                                      |
| ------------------------ | ----------------------------- | ----------------------------- | -------------------- | ---------------------------- | ------------------------------------------------------------ |
| `insCode`                | `"637801642303120"` (string)  | `"3601271742898640"`          | `"7745894403636165"` | `"17914401175772326"`        | TSETMC id                                                    |
| `lVal18AFC`              | ضهرم7054                      | طهرم7054                      | شپنا                 | اهرم                         | Persian symbol                                               |
| `lVal30`                 | اختيارخ اهرم-28000-1405/07/29 | اختيارف اهرم-28000-1405/07/29 | پالايش نفت اصفهان    | صندوق س سهامي كاريزما- اهرمي | name; options encode type, underlying, strike, Jalali expiry |
| `lVal18`                 | `AHRM-O-14050729`             | `AHRM-O-14050729`             | English company      | `CharismaAhromi ETF`         | Latin / contract code                                        |
| `yVal`                   | `"311"`                       | `"312"`                       | `"300"`              | `"305"`                      | type code (see below)                                        |
| `flow`                   | 3                             | 3                             | 1                    | 1                            | 3 = derivatives, 1 = cash market                             |
| `flowTitle`              | بازار مشتقه                   | بازار مشتقه                   | بازار بورس           | بازار بورس                   |                                                              |
| `contractSize`           | 1000                          | 1000                          | 0                    | 0                            | shares per contract                                          |
| `cIsin` / `instrumentID` | IRO9…                         | IROF…                         | IRO1…                |                              | ISIN-like; call vs put prefix differs                        |
| `cgrValCot`              | `3A`                          |                               | `N1`                 |                              | market board code; extra evidence only                       |

**Classifier evidence (verified on these four fixtures, not a complete enum):**

- Option if `flow === 3` and `yVal` is `311` (call) or `312` (put), or name starts with `اختيارخ` / `اختيارف` (Arabic Yeh `ي` in the live payload).
- Symbol: `ض…` call, `ط…` put.
- Strike and expiry are **in the name**, not separate fields on this endpoint. Option-watch has numeric `strikePrice` and Gregorian `endDate` for **active** pairs.
- `GetInstrumentIdentity` also has `cSocCSAC` = `AHRM` and `lSoc30` = issuer name — useful if info is missing, but not required.

Fixtures: `instrument-info-option-zharom.json`, `instrument-info-option-tharom.json`, `instrument-info-stock-shepna.json`, `instrument-info-etf-ahrom.json`, `instrument-identity-option-zharom.json`.

## 3. Daily history

- **URL:** `/api/ClosingPrice/GetClosingPriceDailyList/{insCode}/0` — `0` means the full list. Newest day first.
- One day: `/api/ClosingPrice/GetClosingPriceDaily/{insCode}/{yyyymmdd}` (same object, not an array).
- Days with **zero trades still appear** (`zTotTran=0`, prices often 0 or yesterday’s close). Plan tick jobs only where `zTotTran > 0`.

| Field                   | Maps to `DailyBar`       | Notes                                 |
| ----------------------- | ------------------------ | ------------------------------------- |
| `dEven`                 | `date`                   | Gregorian yyyymmdd                    |
| `priceFirst`            | `priceFirst`             |                                       |
| `pDrCotVal`             | `priceLast`              | last traded                           |
| `pClosing`              | `priceClose`             | VWAP-style closing shown on the site  |
| `priceMax` / `priceMin` | `priceHigh` / `priceLow` | 0 on no-trade days                    |
| `qTotTran5J`            | `volume`                 |                                       |
| `zTotTran`              | `tradeCount`             | **quality denominator**               |
| `qTotCap`               | (not in schema yet)      | rial value; record in notes if needed |
| `insCode`               | string                   | present                               |
| `hEven`                 | last trade time          | not stored on DailyBar                |

Fixture: `daily-list-option-zharom-0.json` (59 days, 20260722–20261017, 50 with trades), `closing-daily-zharom-20261017.json`.

## 4. Instruments on a given day (discovery)

- **URL:** `/api/ClosingPrice/GetInstrmentsHistoryInDay/{yyyymmdd}`
- **This is the expired-contract path.** A 1402 day and a 1403 day both returned option rows (names with 1402/1403 expiries).
- 18 Oct 2026 sample for **20261017**: HTTP 200, **883 938 bytes**, **2201** rows, **629** names starting with `اختيار`. Gzip ~162 KB.
- **20240706:** 1298 rows, 278 options (includes `اختيارخ شستا-1400-1403/07/11`).
- **20230614:** 1252 rows, 276 options.
- **20230325 (near 1402 start):** 1199 rows, 221 options.
- **20230322** once returned nginx **502 HTML**. Retryable; not a captcha. Circuit breaker must not trip on a single 502.
- Payload size ≈ 0.5–0.9 MB/day uncompressed. ~750 session days/year × 3 years ≈ **1–2 GB raw** if every day is stored gzipped ~150 KB → still hundreds of MB. Measure after the first month of `DISCOVER_DAY` jobs.
- Rows include options **and** cash-market names. Filter with the classifier after `GetInstrumentInfo`, or pre-filter names/`instrumentID` prefix `IRO9`/`IROF`.
- `dEven` and `hEven` are **0** in this payload. The date is only in the URL.
- `insCode` is a **JSON number** (quote before parse).
- No `yVal` / `flow` here.

Full body (gzip): `fixtures/raw/instruments-history-in-day-20261017.json.gz`. Shape excerpt: `instruments-history-in-day-20261017.sample.json`.

## 5. Option market watch (active only)

- **URL:** `/api/Instrument/GetInstrumentOptionMarketWatch/1`
- Snapshot of **listed** call/put **pairs**. 18 Oct 2026: **655** rows, **18** distinct `uaInsCode`.
- **Union with one discover day (20261017) is 26 unique underlyings**, not 25. Watch-only: شپنا, تابان. Discover-only: اطلس, بساما, توان, طعام, فرابورس, فزر, كاريس, موج. Course slides said 25; we keep all 26 rather than drop a name. `جوانه.ك` in option names is the cash symbol `جوانه كوچك`.
- Direct link to underlying: `uaInsCode`, `lval30_UA`.
- `strikePrice` (number), `endDate` / `beginDate` (Gregorian `yyyymmdd` strings), `contractSize` (1000 on all 655 rows).
- `insCode_C` / `insCode_P` already strings.
- Not a history API. Do not use it as the only registry source.

Gzip: `option-market-watch-1.json.gz`. Excerpt: `option-market-watch-1.sample.json`.

## 6. Search (optional)

- `/api/Instrument/GetInstrumentSearch/اختیار` and `شپنا` return current matches (`flow: 3` for options). Good for a human check, incomplete for expired contracts.

Fixtures: `instrument-search-ekhtiar.json`, `instrument-search-shepna.json`.

## Checklist from `02-tsetmc-api.md`

- [x] Base host and required headers — `cdn.tsetmc.com`, headers above
- [x] Tick response complete in one call for 275 trades — no pagination seen; **unresolved above ~275**
- [x] Day with no trades — `{"tradeHistory":[]}` (200); occasional empty 500
- [x] Cancelled flag — `canceled`; exists non-zero on liquid days and is excluded from the daily
      `tradeCount` (measured 2026-10-28: `rows − canceled == dailyTradeCount` on 42/43 mismatch days), so
      the cleaner drops those rows
- [x] Transaction number — `nTran`
- [x] Time resolution — seconds; same-second trades ordered by `nTran`
- [x] Ticks exist in **1402** (sample 20230614, 66 trades)
- [x] Daily fields — first/last/close/high/low/volume/trade count/value as table in §3
- [x] Daily trade count vs ticks — exact match on 5 sampled days
- [x] Enumerate expired contracts — `GetInstrmentsHistoryInDay` over 1402–today, then `GetInstrumentInfo`
- [x] Map option → underlying — name + `lVal18` (`AHRM-O-…`); active pairs also have `uaInsCode` on option-watch
- [x] Whether `canceled != 0` rows exist and should be dropped — they exist (e.g. 102 on one
      contract-day) and are dropped; the daily count excludes them
- [ ] Tick truncation on very liquid option days
- [x] Option-watch 18 vs course 25 — union with 20261017 discover is **26**; see §5
- [ ] Full `yVal` enum beyond 300/305/311/312

## Discovery plan for Step 2 (implemented)

1. `DISCOVER_DAY` for each session date using `GetInstrmentsHistoryInDay` (`npm run crawler -- discover --from … --to …`).
2. Keep candidates whose name starts with `اختيار` or ISIN `IRO9`/`IROF`.
3. Upsert `Underlying` from the **same day's cash-market row** whose `lVal18AFC` equals the name hint (or a prefix match for `جوانه.ك` → `جوانه كوچك`).
4. `GetInstrumentInfo` per unique option (`info`); ingest option-watch (`info --watch`) for `uaInsCode` and the watch-only names.
5. Link contracts by watch pair, then by exact/prefix symbol.

Offline check (no network): `npm run crawler -- report` and `discover --from 2026-10-17 --to 2026-10-17 --offline`.
