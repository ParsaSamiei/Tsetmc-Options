# Crawler

The crawler is the **critical path**: the full run takes days. Build it early, make it resumable,
start the real crawl as soon as it is stable, and develop everything else while it runs.

## What a "crawler" is here (plain explanation)

A program that repeatedly (1) takes one unit of work from a queue (e.g. "get ticks for contract X on
day D"), (2) sends one HTTP request, (3) saves the response to disk exactly as received, (4) marks
the work done or failed, and (5) waits a bit before the next one. The queue lives in Postgres so
progress survives crashes, laptop sleep and restarts.

Scale check from the course: ~500,000 requests at 2 req/s ≈ 3 days of continuous running. Since we
avoid 09:00–12:30 Tehran, roughly 85% of each day is usable.

## Stages (CLI commands)

Run as `npm run crawler -- <command>`:

| Command    | Does                                                                                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `discover` | for each day since 1402, fetch the list of traded instruments; keep option candidates                                                                                                               |
| `info`     | fetch identity/details for each unique option insCode; classify; link to underlying                                                                                                                 |
| `daily`    | fetch daily history per option; fill `DailyBar`                                                                                                                                                     |
| `plan`     | enqueue `TICKS` jobs for every (contract, day) where `DailyBar.tradeCount > 0`                                                                                                                      |
| `crawl`    | process pending jobs (all kinds, or `--kind TICKS`), respecting guards                                                                                                                              |
| `work`     | long-running worker: polls `CrawlControl`, processes jobs while `RUNNING`, obeys guards and schedule, writes a heartbeat (`--autostart` sets `RUNNING` at launch, for use before the web UI exists) |
| `clean`    | parse raw files into `Tick` + `QualityReport` (no network; see `06`)                                                                                                                                |
| `candles`  | rebuild `Candle` from `Tick` for `--tf M1/M5/M15/H1` (default: all four), Tehran-aligned buckets                                                                                                    |
| `quality`  | print/export coverage report                                                                                                                                                                        |
| `status`   | queue counts, rate, ETA, disk usage                                                                                                                                                                 |

Common flags: `--from 2025-03-21 --to ...` (Gregorian), `--underlying <symbol>`, `--limit N`
(for small slices and tests), `--dry-run`, `--ignore-market-hours` (only for tiny tests).

Crawl order of work: **1404 option contracts first** (Pass level), then 1403, then 1402 (all needed
for the Excellent goal; pass the disk gate in `03-architecture.md` before starting 1403).
**Only option contracts get tick jobs**; underlyings are registry rows only (owner decision).
Course slides said 25; the 18 Oct 2026 snapshot unions to **26** unique cash underlyings
(see `docs/api-findings.md`). Keep all of them.

Registry commands that exist now:

```bash
npm run crawler -- report
npm run crawler -- discover --from 2026-10-17 --to 2026-10-17 --offline
npm run crawler -- info --offline --watch
npm run crawler -- status
```

`--offline` uses `fixtures/raw` and `data/raw` only. Live discover is polite GETs of
`GetInstrmentsHistoryInDay`. Do not walk 1402–today until Step 4’s `work` loop is in place.

`daily` writes `DailyBar` from `GetClosingPriceDailyList/{insCode}/0`. `plan` enqueues a
`TICKS:{insCode}:{yyyymmdd}` job only when `tradeCount > 0`. Fixture check: ضهرم7054 has 59
listed days and **50 planned tick jobs**. Full corpus size is `plan` after a live `daily` run.

## Job queue behaviour

- Table `CrawlJob` (see `04`). `key` is unique, so running `plan` twice never duplicates work.
- **Claim** the next job atomically so a crash never loses or double-runs it:

```sql
UPDATE "CrawlJob" SET status='RUNNING', attempts=attempts+1, "updatedAt"=now()
WHERE id = (
  SELECT id FROM "CrawlJob"
  WHERE status='PENDING' AND "nextRunAt" <= now() AND kind = $1
  ORDER BY "nextRunAt", id
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING *;
```

- On startup: reset stale `RUNNING` jobs (left by a crash) back to `PENDING`.
- On success: raw file written and indexed → status `DONE`.
- On failure: `attempts < MAX_ATTEMPTS` (default 6) → back to `PENDING` with
  `nextRunAt = now + backoff(attempts)`; otherwise `FAILED` with `lastError`.
- **Idempotent**: if a valid raw file for the job already exists and its hash matches the index,
  mark `DONE` without a request.

## Rate limiting and backoff

- **Sequential** by default (concurrency 1). Delay between requests `REQUEST_DELAY_MS` (default
  500 ms; never below that). This gives ≤2 requests/second including response time.
- Request timeout 20 s.
- Backoff on retryable errors (timeouts, 5xx, network errors): 2 s, 4 s, 8 s, … capped at 5 min,
  plus small random jitter.
- **429 or 403 or HTML/captcha body** ⇒ not a normal error: trip the **circuit breaker**.

## Circuit breaker (blocked handling)

- If N consecutive requests (default 5) return 403/429/non-JSON, or one returns an obvious captcha
  page: set a global state `BLOCKED`, **stop the crawl**, print a clear message, and exit non-zero.
- The human informs the course mentor. Resume only after the human clears the state (e.g.
  `crawl --resume-after-block`).
- Never switch IPs, use proxies, rotate user agents or otherwise evade a block.

## Market-hours guard

- Heavy crawling is **not allowed 09:00–12:30 Asia/Tehran**. During that window the crawler sleeps
  (and logs why) instead of requesting, unless `--ignore-market-hours` is passed for a tiny test.
- Compute Tehran time with the fixed offset +03:30 (no DST). Test the function.

## Worker mode, schedule and web control

`work` is the normal way to run the crawl (`crawl` runs once until the queue is empty or `--limit`).

- Loop every ~3 s: read the `CrawlControl` row, write the heartbeat (`heartbeatAt`, `workerState`,
  `currentJobKey`), then decide. Guards are checked in this order: **blocked**, **desired state**
  (`PAUSED` means idle), **disk**, **Tehran market hours**, **local schedule**. If all pass, claim and
  run exactly one job.
- **Pause** means: finish the current request and its raw-file write, then stop claiming. Nothing is
  abandoned half-written (atomic writes, see below).
- **Start** from the UI only flips `desiredState` to `RUNNING`. The worker process itself must be
  running (`caffeinate -i npm run crawler -- work`, or the Docker `crawler` service). If it is not,
  the UI says so.
- **Queue** from the UI: `/crawl` has a form over `POST /api/crawl/enqueue` that fills `CrawlJob` for a
  date range, after a dry-run preview of the counts and the ETA. It calls the same `enqueueRange` the
  `plan` command calls, so the page and the CLI cannot disagree, and it fetches nothing by itself.
- **Schedule** (the laptop is available only overnight and part of the day): `CRAWL_SCHEDULE` is a
  comma-separated list of daily windows in the laptop's **local time**, e.g.
  `22:00-07:00,13:00-18:00` (windows may cross midnight; empty = always allowed). Outside a window
  the worker idles (`IDLE_SCHEDULE`) instead of exiting. The Tehran market-hours guard always applies
  on top of it, and the status shows which guard is holding the worker. Two things to remember when the
  worker runs in Docker: the container's local time is UTC, and it only sees what `docker-compose.yml`
  forwards, so an unset `CRAWL_SCHEDULE` silently falls back to the default in `src/lib/env.ts`.
- **Clear block**: after the circuit breaker trips, the UI offers "clear block" behind a confirmation
  that says to inform the mentor first. The worker never clears it by itself.
- All of this is plain polling of one table row: no websockets, no signals, no process spawning from
  Next.js.

## Raw storage

- Every response body (including "no trades" responses and error pages that returned 200) is saved
  **unchanged**, then gzipped:

```
data/raw/ticks/{insCode}/{yyyymmdd}.json.gz
data/raw/daily/{insCode}.json.gz
data/raw/info/{insCode}.json.gz
data/raw/discover/{yyyymmdd}.json.gz
```

- Write to a temp file in the same folder, `fsync`, then **atomic rename**, so a crash never leaves a
  half-written file that looks complete.
- Index row in `RawFile` with relative path, bytes, SHA-256 of the **uncompressed** body, HTTP status.
- Save the response **status and key headers** in a sidecar field or small metadata file only if
  Step 1 shows they matter; the body itself is never modified.
- Validate shape **after** saving: JSON parses and expected key exists (e.g. `tradeHistory`). An empty
  list is valid ("no trades"). A missing key is an error (record it, still keep the raw file).

## Disk and laptop concerns (MacBook)

- **Disk guard**: before each job, check free space on the data volume; stop gracefully below
  `MIN_FREE_DISK_GB` (default 10).
- **Sleep**: macOS sleep pauses the process. Run with `caffeinate -i npm run crawler -- work` to
  prevent idle sleep, keep the laptop on power, and note that closing the lid still sleeps the Mac
  unless it is on power with an external display. The crawler must simply **resume** after any
  interruption; that is why the queue is in Postgres.
- **Network changes** (Wi-Fi switch, VPN toggle) cause timeouts; the backoff handles them. Do not
  count a connectivity loss toward the circuit breaker (check basic connectivity before tripping).
- Run the crawler on the host (not inside Docker) during development: simpler, faster file I/O on
  macOS. Docker Compose has a `crawler` service (profile `crawl`) for reproducibility.

## Logging and progress

- One JSON log line per request (job key, status, bytes, duration, attempt) to a rotating file plus
  concise console progress: done/pending/failed counts, requests/min, ETA, free disk.
- `status` command and the web `/crawl` page read the same counts.

## Testing the crawler

- Unit tests (Vitest): backoff schedule, market-hours guard, job claim/retry transitions, atomic raw
  write, shape validation.
- Use a **local mock HTTP server** serving fixtures to test the whole loop (success, 500, timeout,
  429/blocked, empty day) with **no real requests**.
- Before the full crawl: run `crawl --limit 200` on real data, then compute and record in the README
  the average raw bytes per response, DB bytes per tick, request rate, and failure rate. Use them
  for the disk and time estimate (see `03-architecture.md`).

## Environment variables used

`DATABASE_URL`, `RAW_DATA_DIR`, `TSETMC_BASE_URL`, `REQUEST_DELAY_MS`, `MAX_ATTEMPTS`,
`MIN_FREE_DISK_GB`, `REQUEST_TIMEOUT_MS`, `CRAWL_START_DATE`, `CRAWL_SCHEDULE`.
