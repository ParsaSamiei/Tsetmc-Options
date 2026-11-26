# Crawler

The crawler is the **critical path**: the full run takes days. Build it early, make it resumable,
start the real crawl as soon as it is stable, and develop everything else while it runs.

## What a "crawler" is here (plain explanation)

A program that repeatedly (1) takes one unit of work from a queue (e.g. "get ticks for contract X on
day D"), (2) sends one HTTP request, (3) saves the response to disk exactly as received, (4) marks
the work done or failed, and (5) waits a bit before the next one. The queue lives in Postgres so
progress survives crashes, laptop sleep and restarts.

Scale check from the course: ~500,000 requests at 6 req/s ≈ 23 hours of continuous running. Since we
avoid 09:00–12:30 Tehran, roughly 85% of each day is usable (~27 hours wall clock). The rate ceiling
was measured live on 2026-11-12: 8 req/s sustained with zero blocks (`api-findings.md`).

## Stages (CLI commands)

Run as `npm run crawler -- <command>`:

| Command    | Does                                                                                                                                                                                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `discover` | for each day since 1402, fetch the list of traded instruments; keep option candidates                                                                                                                                                                                                                      |
| `info`     | fetch identity/details for each unique option insCode; classify; link to underlying                                                                                                                                                                                                                        |
| `daily`    | fetch daily history per option; fill `DailyBar`                                                                                                                                                                                                                                                            |
| `plan`     | enqueue `TICKS` jobs for every (contract, day) where `DailyBar.tradeCount > 0` (`--last 10` = the ten newest traded days)                                                                                                                                                                                  |
| `crawl`    | with `--last N`/`--from`: queue that range like the page's preset, then process pending jobs (all kinds, or `--kind TICKS`) under the guards; then clean, rebuild candles and re-plan ticks for the days it fetched (`--no-post` skips the finish)                                                         |
| `work`     | long-running worker: polls `CrawlControl`, processes jobs while `RUNNING`, obeys guards and schedule, writes a heartbeat (`--autostart` sets `RUNNING` at launch, for use before the web UI exists). `npm run dev` runs one next to the web app; `npm run dev:web` starts the app alone                    |
| `clean`    | parse raw files into `Tick` + `QualityReport` (no network; see `06`)                                                                                                                                                                                                                                       |
| `ingest`   | rebuild the **whole** database from the raw store, offline: discover/info/daily back into instruments + bars, recreate the `TICKS` `RawFile` index from disk, then `clean` + `candles`. `--reset` truncates every table first (disaster recovery after the DB volume is lost); `--dry-run` previews counts |
| `candles`  | rebuild `Candle` from `Tick` for `--tf M1/M5/M15/H1` (default: all four), Tehran-aligned buckets                                                                                                                                                                                                           |
| `quality`  | print/export coverage report                                                                                                                                                                                                                                                                               |
| `status`   | queue counts, rate, ETA, disk usage                                                                                                                                                                                                                                                                        |

Common flags: `--from 2025-03-21 --to ...` (Gregorian), `--underlying <symbol>`, `--limit N`
(for small slices and tests), `--dry-run`, `--ignore-market-hours` (only for tiny tests),
`--last N` (the N newest days that traded, for `plan` and `crawl`), `--no-post` (network only: no
clean, candles or re-plan).

## One command: crawl, then clean, then candles

A crawl that stops after the download is half a pipeline: the site reads `Tick` and `Candle`, not
the gzip files. So both entry points finish the job themselves:

- `crawl` runs `clean` and `candles` for the range it fetched once the queue is empty
  (`postProcess` in its JSON output; `--no-post` turns it off).
- `work` runs the same step whenever the queue drains after at least one successful job
  (`onQueueDrained`), with a moving window, so a long-lived worker keeps the database current.
- `work` also repairs **stranded days** once at startup (`postProcessOnStart`): a run stopped between
  its last fetch and the drain leaves raw tick files with no `Tick`/`QualityReport` rows, and the
  drain pass would never look at them again because it is scoped to the files that pass fetched.
  Every drain pass includes those days too, so a failed finish is retried without a restart.

The finishing step also **re-plans the ticks for the range** (`replan` in that JSON entry),
**queues history for option contracts that have none** (`history`), **links the contracts it
listed to their underlying** (`link`) and **asks again for a tick day the site answered empty**
(`retry`). The last one exists because an empty `{"tradeHistory":[]}` on a day the site's own daily
bar says traded is a transient answer, not a fact: the same URL served the full history minutes
later. A contract-day is retried only while its `TICKS` job has fewer than three attempts, so a day
that really is empty stops being asked and stays visible as `MISMATCH`. Ticks can only be planned for days that already have a daily
bar, so a range queued from the UI before the `DAILY_HISTORY` jobs ran was priced against stale data
and left the contracts that refreshed late without ticks. The range it re-plans is the one the run
was asked for — the days of the tick and discover jobs it finished — pushed up to the newest day the
refreshed history proves, because a range queued this morning names the days that had traded then and
today's session only becomes visible once the history lands. A discover day only enqueues identity
jobs, so a contract listed today would otherwise have no bars and stay invisible to the tick plan and
the coverage table. `crawl` therefore finishes, re-plans and drains again (at most four passes) until
nothing is added, and `work` lets the refilled queue run on its next loop. `--no-post` turns this off
too: it keeps the run strictly to the jobs that were already queued.

With a range, `crawl` queues it first, so one command covers the whole ask:

```bash
npm run crawler -- crawl --last 10          # queue the ten newest traded days, then drain them
npm run crawler -- crawl --from 2026-10-14 --to 2026-10-27
```

That is the same set of jobs the page's «۱۰ روز» preset writes (discover, daily history, ticks). A
repeated run adds no tick or discover job that is already queued or done; it does re-queue the daily
histories, because that refresh is how a contract's newest trading days appear.

Both steps are offline and idempotent (a day is deleted and re-written inside one transaction,
`06`), so a stopped or failed post-process is safe to rerun with `npm run crawler -- clean` and
`npm run crawler -- candles`. The web page never runs them: it may not import `crawler/`, so it
only shows what exists (`/api/crawl/coverage`).

Daily history is the exception that needs no cleaning: `GetClosingPriceDailyList` is parsed straight
into `DailyBar`. Its jobs are per contract and never expire, so **queuing a range again re-queues the
finished ones** (`refreshed` in the enqueue response) — otherwise a contract crawled in September
would keep its September data forever. A daily job that runs online always asks the site for that
reason; the stored raw is only reused with `--offline` (or when the fixture supplies it). Reusing it
online made a "refresh" finish in 20 ms per contract and leave the newest days out while the job
still reported `DONE`.

Crawl order of work: **1404 option contracts first** (Pass level), then 1403, then 1402 (all needed
for the Excellent goal; pass the disk gate in `03-architecture.md` before starting 1403).
**Only option contracts get tick jobs**; underlyings are registry rows only (owner decision).
Course slides said 25; the 18 Oct 2026 snapshot unions to **26** unique cash underlyings
(see `docs/api-findings.md`). Keep all of them.

The live registry on 2026-10-28 holds **47** underlyings for 1,365 contracts, because exchange-traded
funds are optionable too (اهرم alone has 98 contracts) and they were outside that first snapshot.

Until then, linking only happened in `info --watch`: a discover day lists contracts without their
underlying code, a crawl ran `info` per contract but never the linking pass, and the registry ended
up with 471 current contracts that no page grouping by underlying could show. The finishing step of
`crawl` and `work` now resolves the unlinked ones from the underlying named in the contract itself
(`link` in its JSON output). The 11 that remain are expired 1402 series whose underlying is not in
the registry at all; they stay unlinked rather than being guessed.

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
  167 ms = 6 req/s; floor 125 ms = the measured 8 req/s ceiling, never below that). This gives
  ≤6 requests/second including response time at the default.
- **Adaptive request timeout.** The first attempt aborts after `REQUEST_TIMEOUT_FIRST_MS`
  (default 3 s) and a retry after `REQUEST_TIMEOUT_RETRY_MS` (default 5 s). Hangs are server
  stalls, not slow files: across 13,181 large (≥10 KB) tick responses the p99 was 459 ms and only
  0.02% took over 5 s, yet 20 s retry timeouts consumed ~90% of the crawl's wall-clock (429 stalls
  ≥15 s ≈ 4.8 h of waiting). Short budgets on both attempts abort a stall early and retry, which
  the logs show succeeds quickly; a genuinely slow file that exceeds its budget is retried up to
  `MAX_ATTEMPTS`. The one-shot `discover`/`info`/`daily` commands keep the uniform
  `REQUEST_TIMEOUT_MS` (default 20 s).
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

- Heavy crawling is **not allowed 09:00–12:30 Asia/Tehran on trading days** (Saturday–Wednesday).
  During that window the crawler sleeps (and logs why) instead of requesting, unless
  `--ignore-market-hours` is passed for a tiny test. On Thursday and Friday the market is closed, so
  there is no live trading to protect and the crawl may run all day.
- Compute Tehran time with the fixed offset +03:30 (no DST). Test the function.

## Worker mode, schedule and web control

`work` is the normal way to run the crawl (`crawl` runs once until the queue is empty or `--limit`).

- Loop every ~3 s: read the `CrawlControl` row, write the heartbeat (`heartbeatAt`, `workerState`,
  `currentJobKey`), then decide. Guards are checked in this order: **blocked**, **desired state**
  (`PAUSED` means idle), **disk**, **Tehran market hours**, **local schedule**. If all pass, claim and
  run exactly one job.
- **Pause** means: finish the current request and its raw-file write, then stop claiming. Nothing is
  abandoned half-written (atomic writes, see below).
- **Stop the process** (`npm run dev`'s Ctrl-C, `SIGTERM` from Docker) means the same thing: the job
  in flight finishes, nothing more is claimed, and `runWorker` returns `stopped: "SIGNAL"`. A second
  signal exits immediately.
- **Post-processing** — the clean/candles/re-plan pass after a drain — can run for tens of minutes
  with no job to claim. It keeps writing a `POST_PROCESSING` heartbeat, because the UI treats a
  heartbeat older than 30 s as a dead worker; without it a busy worker is reported as not running.
  While it runs, the worker also publishes its pace into `CrawlControl.postProgress` (a JSON column,
  the only channel between the worker process and the web app): the current stage, and for `clean`
  and `candles` a `done`/`total` count plus the active milliseconds spent. `clean` counts raw tick
  files; `candles` counts rebuild steps (one per timeframe per contiguous day-run). The totals are
  named once up front (`countTickFiles` mirrors the cleaner's filter, so the count matches the work),
  and the elapsed time is banked per stage on every transition so interleaved runs cannot distort a
  stage's pace. Writes are throttled to ~2 s and fire-and-forget — a failed write never interrupts the
  rebuild — and the column is cleared in a `finally` when the pass ends, so the crawl page shows an
  ETA only while a pass is actually running. The status API turns the pace into a per-stage and
  overall estimate (`remaining × ms per unit`); a stage with no finished unit yet reads as "unknown"
  rather than a guessed number. The same reporting wraps the startup repair of stranded days.
- **Start** from the UI only flips `desiredState` to `RUNNING`. The worker process itself must be
  running (`npm run dev` starts one next to the web app, or `caffeinate -i npm run crawler -- work`,
  or the Docker `crawler` service). If it is not, the UI says so and shows the command; the queue
  keeps its rows and resumes as soon as a worker runs again. Run exactly one worker: each one is a
  separate rate-limited client, so two workers double the request rate.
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
  `RAW_DATA_DIR`, `CRAWL_LOG_DIR` and `EXPORT_DIR` are forwarded **and mounted**, because the web app
  reads `crawl.jsonl` from the host to compute the rate and the ETA — an unmounted log dir makes the
  page report the last host run instead of the running worker.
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

### Rebuilding from raw (disaster recovery)

Because the raw store is the source of truth, the whole database can be rebuilt from it with no
network — `npm run crawler -- ingest --reset`. This is the recovery path when the Postgres volume is
lost (e.g. Docker Desktop storage wiped): the gzip files on the host survive, and `ingest` replays
them through the same offline processors a crawl uses.

Order: `discover` → `info` → `daily` rebuild instruments, underlyings and daily bars (and their
`RawFile` rows); then the `TICKS` `RawFile` index is recreated from the files on disk; then `clean`
(`Tick` + `QualityReport`) and `candles`. The index step is needed because `clean` reads tick files
_through_ `RawFile`, and only the online tick fetcher normally writes that index. A kept failure body
that is not JSON (a timeout message) is indexed `httpStatus: 0` so `clean` skips it rather than
parsing it as trades. Every step upserts or delete-and-rewrites, so a rerun is harmless; `--dry-run`
previews the file counts without writing.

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
`MIN_FREE_DISK_GB`, `REQUEST_TIMEOUT_MS`, `REQUEST_TIMEOUT_FIRST_MS`, `REQUEST_TIMEOUT_RETRY_MS`,
`CRAWL_START_DATE`, `CRAWL_SCHEDULE`.
