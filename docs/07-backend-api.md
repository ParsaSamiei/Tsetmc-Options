# Backend API

Implemented as **Next.js route handlers** under `src/app/api/`. Data endpoints are read-only (GET); the
only write endpoint is `POST /api/crawl/control`. No authentication (local tool), no CORS exposure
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

## Endpoints

| Method + path                          | Query params                                                                                                             | Returns                                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                      | none                                                                                                                     | `{ ok, db: true }`                                                                                                                                    |
| `GET /api/underlyings`                 | none                                                                                                                     | the 25 underlyings with contract counts                                                                                                               |
| `GET /api/instruments`                 | `underlying`, `type` (CALL/PUT), `expiryFrom`, `expiryTo`, `strikeMin`, `strikeMax`, `q`, `hasTicks`, `page`, `pageSize` | paginated instrument list                                                                                                                             |
| `GET /api/instruments/{id}`            | none                                                                                                                     | one instrument with first/last trade day, tick-day count                                                                                              |
| `GET /api/instruments/{id}/daily`      | `from`, `to`                                                                                                             | daily bars                                                                                                                                            |
| `GET /api/instruments/{id}/days`       | none                                                                                                                     | list of days that have ticks (for the day picker)                                                                                                     |
| `GET /api/instruments/{id}/ticks`      | `date` (required), `cursor`, `limit`                                                                                     | ticks of that day, ascending, with `nextCursor`                                                                                                       |
| `GET /api/instruments/{id}/candles`    | `tf` (M1/M5/M15/H1), `from`, `to`                                                                                        | candles                                                                                                                                               |
| `GET /api/instruments/{id}/last-price` | `at` (ISO timestamp)                                                                                                     | last traded tick at or before `at`                                                                                                                    |
| `GET /api/chain`                       | `underlying`, `expiry`, `at` (ISO timestamp)                                                                             | option chain: per strike, last Call and Put premium as of `at`                                                                                        |
| `GET /api/stream`                      | `underlying`, `date` (required), `cursor`, `limit`                                                                       | merged time-ordered ticks across the underlying's contracts, with `nextCursor`                                                                        |
| `GET /api/quality/summary`             | none                                                                                                                     | coverage and match metrics (Pass/Target/Excellent checks)                                                                                             |
| `GET /api/quality/instruments/{id}`    | `from`, `to`                                                                                                             | per-day quality rows                                                                                                                                  |
| `GET /api/quality/gaps`                | `status`, `page`, `pageSize`                                                                                             | worst gaps list                                                                                                                                       |
| `GET /api/crawl/status`                | none                                                                                                                     | worker state and `workerAlive`, `desiredState`, blocked flag and reason, queue counts by kind/status, rate, ETA, disk free, schedule, recent failures |
| `POST /api/crawl/control`              | JSON body `{ action }` with `start`, `pause` or `clear-block`                                                            | updated control state                                                                                                                                 |

Notes:

- `{id}` is the **internal integer id**; also accept lookup by `insCode` via `GET
/api/instruments?insCode=` for convenience.
- Tick cursor = the last returned `(ts, seq)` encoded as an opaque string.
- Ticks endpoint **requires `date`** so no one accidentally requests millions of rows.

## Crawl control endpoint

- Writes only the `CrawlControl` row (see `04`); **never spawns or kills processes**.
- `start` sets `desiredState = RUNNING`, `pause` sets `PAUSED`. Both are idempotent. `start` while
  `blocked` returns `409` with a clear message; the block must be cleared first.
- `clear-block` requires `{ "action": "clear-block", "confirm": true }`.
- No login exists, so protect it: the server is reachable from localhost only (dev server default;
  Docker publishes `127.0.0.1:3000`), the handler rejects requests whose `Origin`/`Host` do not match,
  and the body is validated with zod. Document this limitation in the README.
- `workerAlive` in the status response is `heartbeatAt` newer than 30 seconds.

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

## Tests

- Vitest tests for each handler's validation (bad params → 400) and one happy path each using the
  seed dataset.
- One test that the tick endpoint refuses a missing `date` and an over-large `limit`.
