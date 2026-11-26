# Backend API

Implemented as **Next.js route handlers** under `src/app/api/`. Data endpoints are read-only (GET); the
only write endpoints are `POST /api/crawl/control` and `POST /api/crawl/enqueue`, and neither performs
an HTTP request to TSETMC. No authentication (local tool), no CORS exposure
beyond same-origin. The same endpoints feed the frontend and give the
course a documented API.

## Conventions

- JSON responses; dates/times in **ISO 8601** (Gregorian, UTC for timestamps, `YYYY-MM-DD` for
  trading dates). The UI converts to Jalali/Tehran time.
- Query parameters validated with **zod**; invalid input → `400` with `{ error, details }`.
- Pagination: `page` + `pageSize` (default 50, max 200) for lists; **cursor** pagination for ticks.
- Hard caps: ticks per request ≤ 5,000; candles per request ≤ 5,000; reject wider ranges with a
  clear `400` rather than timing out.
- Prices are integers (rials). `BigInt` values (volume) are serialized as numbers when safe, else
  strings; define one helper and use it everywhere.
- Errors: `404` for unknown ids, `500` generic with a logged detail; never leak SQL.
- Caching: data is mostly static after the crawl; use `Cache-Control: public, max-age=60` for
  read endpoints (except `/api/crawl/status`).
- As built (performance pass, 2026-11-20): tick/day **counts** are aggregated from `QualityReport`,
  never from `Tick` (the cleaner writes both in one transaction — see `06`); the `[id]` data
  endpoints check existence with a single primary-key lookup instead of computing full instrument
  detail; and `collectQuality` keeps its result in process memory for 60 s (keyed by `gapLimit`),
  since the numbers only change when the cleaner runs. `generatedAt` stays the computation time.
- Every endpoint here has a page in the UI at `/cookbook/<slug>` — parameter table, response shape and a
  try-it panel that runs the request against this same origin. `src/lib/cookbook.ts` is the catalogue
  they are generated from, and `cookbook.test.ts` fails if a route handler under `src/app/api/` has no
  page there. Reads are runnable in the browser; the two `POST` endpoints are documented with their
  `curl` only, because the queue form and the Start/Pause buttons on `/crawl` already gate them behind
  a preview. See `08-frontend.md`, "Cookbook and documents pages".

## Endpoints

| Method + path                          | Query params                                                                                                                                                                                   | Returns                                                                                                                                                                                                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/health`                      | none                                                                                                                                                                                           | `{ ok, db: true }`                                                                                                                                                                                                                                                                         |
| `GET /api/underlyings`                 | none                                                                                                                                                                                           | the 25 underlyings with contract counts                                                                                                                                                                                                                                                    |
| `GET /api/instruments`                 | `underlying`, `type` (CALL/PUT), `expiryFrom`, `expiryTo`, `strikeMin`, `strikeMax`, `q`, `hasTicks`, `expiryState` (active/expired), `sort` (symbol/expiryAsc/expiryDesc), `page`, `pageSize` | paginated instrument list                                                                                                                                                                                                                                                                  |
| `GET /api/instruments/{id}`            | none                                                                                                                                                                                           | one instrument with first/last trade day, tick-day count                                                                                                                                                                                                                                   |
| `GET /api/instruments/{id}/daily`      | `from`, `to`                                                                                                                                                                                   | daily bars                                                                                                                                                                                                                                                                                 |
| `GET /api/instruments/{id}/days`       | none                                                                                                                                                                                           | list of days that have ticks (for the day picker)                                                                                                                                                                                                                                          |
| `GET /api/instruments/{id}/ticks`      | `date` (required), `cursor`, `limit`, `order` (`asc` default, `desc`)                                                                                                                          | ticks of that day in the requested order, with `nextCursor`                                                                                                                                                                                                                                |
| `GET /api/instruments/{id}/candles`    | `tf` (M1/M5/M15/H1), `from`, `to`                                                                                                                                                              | candles                                                                                                                                                                                                                                                                                    |
| `GET /api/instruments/{id}/last-price` | `at` (ISO timestamp)                                                                                                                                                                           | last traded tick at or before `at`                                                                                                                                                                                                                                                         |
| `GET /api/chain`                       | `underlying`, `expiry`, `at` (ISO timestamp)                                                                                                                                                   | option chain: per strike, last Call and Put premium as of `at`                                                                                                                                                                                                                             |
| `GET /api/stream`                      | `underlying`, `date` (required), `cursor`, `limit`                                                                                                                                             | merged time-ordered ticks across the underlying's contracts, with `nextCursor`                                                                                                                                                                                                             |
| `GET /api/quality/summary`             | none                                                                                                                                                                                           | coverage and match metrics (Pass/Target/Excellent checks)                                                                                                                                                                                                                                  |
| `GET /api/quality/instruments/{id}`    | `from`, `to`                                                                                                                                                                                   | per-day quality rows                                                                                                                                                                                                                                                                       |
| `GET /api/quality/gaps`                | `status`, `page`, `pageSize`                                                                                                                                                                   | worst gaps list                                                                                                                                                                                                                                                                            |
| `GET /api/crawl/status`                | none                                                                                                                                                                                           | worker state and `workerAlive`, `desiredState`, blocked flag and reason, `crawlProgress` (per-kind fetch pace + ETA, null when the queue is empty), `postProgress` (clean/candle pace + ETA, null when idle), queue counts by kind/status, rate, ETA, disk free, schedule, recent failures |
| `GET /api/crawl/coverage`              | `days` (1–180, default 30) or `from`+`to` (Gregorian, at most 400 days)                                                                                                                        | per day: traded contract-days, raw tick files, contract-days the cleaner processed, jobs still queued; plus all-time totals, the oldest/newest traded day and the window                                                                                                                   |
| `POST /api/crawl/control`              | JSON body `{ action }` with `start`, `pause` or `clear-block`                                                                                                                                  | updated control state                                                                                                                                                                                                                                                                      |
| `POST /api/crawl/enqueue`              | JSON body `{ kinds, days \| from+to, confirm? }`                                                                                                                                               | job counts for the range, then the queue after writing                                                                                                                                                                                                                                     |

Notes:

- `{id}` is the **internal integer id**; also accept lookup by `insCode` via `GET
/api/instruments?insCode=` for convenience.
- Tick cursor = the last returned `(ts, seq)` encoded as an opaque string.
- Ticks endpoint **requires `date`** so no one accidentally requests millions of rows.
- Instruments: `expiryState=active` keeps contracts whose expiry is today (Asia/Tehran) or later,
  `expired` keeps those before today; a contract with unknown expiry matches neither. `sort`
  defaults to `symbol` (symbol, strike, type); `expiryAsc`/`expiryDesc` order by expiry with
  unknown expiries last in both directions and the symbol order as tie-breaker, so pages stay
  stable. Both compose with the expiry range filters.

## Crawl control endpoint

- Writes only the `CrawlControl` row (see `04`); **never spawns or kills processes**.
- `start` sets `desiredState = RUNNING`, `pause` sets `PAUSED`. Both are idempotent. `start` while
  `blocked` returns `409` with a clear message; the block must be cleared first.
- `clear-block` requires `{ "action": "clear-block", "confirm": true }`.
- No login exists, so protect it: the server is reachable from localhost only (dev server default;
  Docker publishes `127.0.0.1:3000`), the handler rejects requests whose `Origin`/`Host` do not match,
  and the body is validated with zod. Document this limitation in the README.
- `workerAlive` in the status response is `heartbeatAt` newer than 30 seconds.
- `control.postProgress` is the worker's offline clean/candle pace, read from the `CrawlControl`
  JSON column (see `05`). It is `null` when no pass is running. Otherwise it carries `stage`
  (`clean`/`candles`/`maintenance`), `startedAt`/`updatedAt`, a `done`/`total` count for each of
  `clean` (raw files) and `candles` (rebuild steps), and `eta` in **seconds**: `clean`, `candles`
  and `total`. Each ETA is `remaining × observed ms per unit`, `null` until that stage has finished
  its first unit (an honest "unknown"), and `0` once the stage is complete; `total` is the sum only
  when every unfinished stage has a measured pace. A malformed column reads as `null`, never a crash.
- `crawlProgress` is the fetch-phase counterpart, derived entirely from reads — the `CrawlJob`
  group-by counts and the tail of the crawl log — so it needs no worker change or migration. It is
  `null` when no kind has any job at all. Otherwise it carries `windowMinutes` (the log window the
  rate was measured over) and one row per kind in fixed order (`DISCOVER_DAY`, `INSTRUMENT_INFO`,
  `DAILY_HISTORY`, `TICKS`): `done` (`DONE` + `SKIPPED`), `remaining` (`PENDING` + `RUNNING`),
  `total`, `ratePerMinute` (that kind's completions per minute inside the window) and `etaSec`
  (`remaining / rate × 60`). `FAILED` jobs are excluded from the counts and stay in the failures
  table. An ETA is `null` while a kind still has work but no measured rate yet, and `0` once the
  kind is complete; the top-level `etaSec` is the sum only when every unfinished kind has a measured
  rate, otherwise `null`. Because `done` is cumulative, the bars show lifetime progress of the
  queue, not just the current run. It also carries `dateFrom`/`dateTo`: the oldest and newest
  `CrawlJob.date` in the queue as `YYYY-MM-DD` (both `null` when no job carries a date, e.g. only
  identity jobs are planned), so the panel can name the calendar span the crawl covers.

## Enqueue endpoint

`POST /api/crawl/enqueue` is the queue form on `/crawl`. It writes `CrawlJob` rows and nothing else —
no TSETMC request leaves the process, and the worker still has to be running with
`desiredState = RUNNING` before any of it is fetched.

- Body: `{ kinds: ("DISCOVER_DAY" | "DAILY_HISTORY" | "TICKS")[], days | from (+ to?), confirm? }`.
  `INSTRUMENT_INFO` is not accepted: processing a discover day already enqueues the identity jobs for
  whatever it found, so asking for them separately would be a second source of truth.
- `days: N` resolves to the N newest days that actually traded (`DailyBar.tradeCount > 0`), so
  "the last 10 days" means ten trading days even though the market closes Thursday and Friday. It
  wins over `from`/`to`, and the response echoes the resolved `range` as `YYYY-MM-DD`.
- Without `confirm` the range is priced with a dry run and no rows are written
  (`{ preview: true, range, counts, total, eta, pending }`). The UI shows that before it lets the user commit.
- With `confirm: true` the same plan is written. Job keys are the ones `crawler plan` produces
  (`TICKS:<insCode>:<yyyymmdd>`), and `createMany` uses `skipDuplicates`, so queueing a range twice is
  a no-op instead of a doubled queue.
- `DAILY_HISTORY` is per contract, so a date range selects the _contracts_ to refresh, not days, and
  finished jobs are re-queued (`refreshed` in the response) because one response carries the whole
  series — otherwise a contract would keep the data of the day it was last crawled.
- `TICKS` only plans days that already have a daily bar with `tradeCount > 0`, exactly like the planner.
- A confirm over `MAX_ENQUEUE_JOBS` (300,000) is refused with 400 before anything is written, so a typo
  in a year cannot queue more work than the whole crawl is worth.
- Same-origin and zod validation as above. This schema answers validation errors **in Persian**, because
  the crawl page prints `details[0]` verbatim and `docs/12` forbids English in the UI.

## Coverage endpoint

`GET /api/crawl/coverage?days=30` answers "what has been crawled and what has not" without a new
table: `DailyBar` says what should exist, `RawFile` what was fetched, `QualityReport` what the
cleaner processed and `CrawlJob` what is still queued. One day row therefore reads as
`{ day, expected, raw, cleaned, pending }`, all in contract-days; the totals add
`tradedDays`, `crawledDays`, `rawFiles`, `contractDaysExpected`, `contractDaysMissing` and
`pendingJobs`. `earliestDay`/`latestDay` say which months the daily bars cover at all, so a calendar
knows where to stop. It is a separate endpoint from `/status` because it scans more tables and does
not need the 5-second poll.

The crawl page's calendar asks for one Jalali month as a Gregorian range
(`?from=2026-10-23&to=2026-11-21`), because API and URL values stay Gregorian (`08`); a range must
name both ends, run `from <= to` and span at most 400 days, and its window then reports `limit:
null`. Without a range the endpoint keeps the newest-`days` behaviour for scripts.

## Implementation notes

- Put query logic in `src/lib/queries/*.ts` (plain functions using Prisma, or raw SQL where needed)
  so route handlers stay thin and the functions are unit-testable.
- Use raw SQL (`$queryRaw`) for the tick range scan, last-price lookup and candle aggregation where
  Prisma's query builder is awkward; always parameterize.
- A small seed dataset in `fixtures/seed/` backs automated tests (use a test database or
  transactions; do not run tests against the crawl database).

## As built (Step 6)

- `src/lib/apiSchemas.ts` holds one zod schema per endpoint, `src/lib/handlers.ts` holds the handler
  functions, and each `src/app/api/**/route.ts` is a three-line wrapper that passes in the shared
  Prisma client. Handlers take `prisma` as an argument, so tests run them against a throwaway
  database without a running Next server.
- `src/lib/queries/instruments.ts` (catalog, daily bars, day picker, quality rows/gaps),
  `src/lib/queries/ticks.ts` (tick page, stream, last price, chain), `src/lib/queries/candles.ts`,
  `src/lib/queries/quality.ts` and `src/lib/queries/crawlStatus.ts` own the SQL.
- Steps 4/5 code that the API needs moved from `crawler/src` to `src/lib` (`control`, `schedule`,
  `guards`, `queue`, `crawlLog`, `testDb`), because the web must not import from `crawler/` (docs/03).
- `/api/crawl/status` reads the tail of `crawl.jsonl` for rate, average size and the last request,
  because the worker's counters live in another process. `ETA` is hours, derived from the observed
  requests-per-minute and the pending count.
- `Cache-Control: public, max-age=60` on reads, `no-store` on status and control responses; errors
  are `{ error, details }` and a 500 never carries the driver message.
- `date` is required for ticks, `limit` is capped at 5,000, cursors are opaque base64url of
  `(ts, instrumentId, seq)`, and `insCode` lookups happen through `GET /api/instruments?insCode=`.
  `order=desc` reads the day backwards from its last trade — the same PK range scan, with the cursor
  then meaning "older than this" — and the response echoes `order` so a client cannot misread a page.
- `isSameOrigin` accepts any loopback alias at the same port: Next reports the dev request URL as
  `localhost` while a page opened through `http://127.0.0.1:3000` sends that as its `Origin`, and
  refusing that broke the write buttons for anyone using the IP.
- `POST /api/crawl/enqueue` (Step 7 follow-up) reaches `enqueueRange` in `src/lib/queue.ts`, the same
  function the `crawler plan` CLI calls, so the page and the CLI cannot drift apart.

## Tests

- Vitest tests for each handler's validation (bad params → 400) and one happy path each using the
  seed dataset.
- One test that the tick endpoint refuses a missing `date` and an over-large `limit`.
