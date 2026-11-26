# tsetmc-options

University course project (IUST, Trading Algorithms, Phase 1): a local web platform that discovers, crawls, stores, cleans, and serves **tick data** for the Iranian **options** market from TSETMC.

Phase 1 covers 25 underlyings and their option contracts (active and expired) from 1402 onward; the stored daily history reaches back to 1401-05-31, which is why the date pickers start at 1401. Phase 2 (AI research) is out of scope.

```
TSETMC  →  crawler (Node)  →  data/raw gzip files
                                ↓ cleaner
                         PostgreSQL (ticks, quality, candles)
                                ↓ Prisma
                         Next.js API + Persian RTL UI
```

## Status

Roadmap Steps 1–7, 9 and 10 are done: registry + daily history + job planner (3), queue and tick worker (4), cleaner and quality report (5), candle builder (6), and the Persian RTL web app with charts, chain, contract, crawl control and quality pages (7). Reproducibility from a clean clone was verified in an isolated database (9/10). Step 11's demo script, architecture diagram and report outline are drafted in `docs/13-demo-and-report.md`; the spoken rehearsal is the human's.

The follow-ups asked for once the app ran locally are in place: jobs are queued from `/crawl`, the worker runs unscheduled, «پوشش داده» shows which days are harvested, the overview opens with the last crawled day, the contract chart has a «روزانه» view of the full daily history up to the selected day, and the instruments and crawl date fields are Persian pickers. The app also documents itself: `/docs` renders these very `docs/*.md` files in the Persian shell, and `/cookbook` explains all 18 API endpoints with a panel that runs each read request from the page. `docs/11-roadmap.md` records each change.

Step 8 — the real 1404 crawl slice — is **not run**: it needs the human's go-ahead on the disk gate. `docs/measurements.md` has the measured bytes/tick and the extrapolation for the full crawl.

## Prerequisites

- macOS, Docker Desktop, Node 22 (`nvm use` from `.nvmrc`)
- Free disk: keep at least 10 GB free (the crawler refuses to start below it); the full crawl must stay under ~50 GB (see `docs/03-architecture.md`)

## One-command start

```bash
cp .env.example .env
docker compose up --build
```

Then open [http://localhost:3000](http://localhost:3000). The server is bound to localhost only.

Load the small real dataset so the charts have data on a fresh database:

```bash
docker compose --profile seed run --rm seed    # or, on the host: npm run seed
```

Daily development (Postgres in Docker, app on the host):

```bash
docker compose up -d db
npx prisma migrate dev
npm run dev
```

`npm start` does **not** work: `next.config.ts` uses `output: "standalone"` for the Docker image, and Next rejects `next start` in that mode. Run the production build with `node .next/standalone/server.js` after copying `.next/static` and `public` into `.next/standalone`, or just use `docker compose up`.

The five data pages are `force-dynamic` (rendered per request) rather than prerendered, because an image build has no database to read from. `/crawl` is static and fetches client-side.

`npm run dev` starts **both** the Next.js app and the crawl worker in one terminal (the queue only
moves while a worker process is alive), and Ctrl-C stops both after the job in flight. Use
`npm run dev:web` when you only want the web app — queued jobs then wait until a worker runs.

Nothing crawls by itself when the stack is started with `docker compose up`: that starts the database
and the web app only. The crawl is run by a worker process, and the `/crawl` page both queues its
jobs and starts or pauses it — see [Crawler](#crawler).

## Crawler

All commands run on the host (or in the `crawler` container) and need Postgres up. `--offline` reads saved fixtures / `data/raw` and never calls TSETMC. `npm run crawler -- help` lists everything.

```bash
npm run crawler -- report                                                            # fixture registry coverage
npm run crawler -- discover --from 2026-10-17 --to 2026-10-17 --offline             # instrument registry
npm run crawler -- info --offline --watch                                            # contract identity
npm run crawler -- daily --offline --insCode 637801642303120                         # daily history
npm run crawler -- plan --last 10                                                   # tick jobs for the 10 newest traded days
npm run crawler -- crawl --last 10                                                  # queue that range, drain it, clean, candles, re-plan
npm run crawler -- crawl --limit 200                                                # worker, one pass then clean+candles for what it fetched
npm run crawler -- work                                                             # worker, until stopped from the UI
npm run crawler -- clean --from 2026-10-14 --to 2026-10-17                           # raw → ticks + quality
npm run crawler -- quality --from 2026-10-14 --to 2026-10-17                         # re-run the checks only
npm run crawler -- candles --from 2026-10-14 --to 2026-10-17                         # M1/M5/M15/H1
npm run crawler -- status                                                            # jobs, registry, disk, worker
```

Long runs on a MacBook: `caffeinate -i npm run crawler -- work`. The worker idles outside the `CRAWL_SCHEDULE` windows and during the Tehran 09:00–12:30 market window, so it can stay running around the clock. If it dies, rerun the same command — the queue resumes. `npm run dev` already includes one worker, so do not also start the Docker `crawler` service or a second `work`: two workers double the request rate.

`CRAWL_SCHEDULE` may be left empty, which drops the time-window rule entirely and lets the worker
run whenever it is told to. That is the setting on this machine: the human starts and stops the crawl
by hand. The Tehran market-hours blackout and the 125 ms floor between requests (8 req/s, the
measured ceiling) are not configurable off — they come from `docs/00-ai-instructions.md`.

### Driving the crawl from the web app

The `/crawl` page has a form that fills the queue, so no CLI is needed to plan work:

1. Pick the range in the Persian calendar (سال / ماه / روز selects, 1401 onward; the page posts the
   Gregorian ISO the API expects), or press **۵ / ۱۰ / ۳۰ روز** for the newest traded days, tick the kinds
   (`DISCOVER_DAY`, `DAILY_HISTORY`, `TICKS`), press **پیش‌نمایش** to price the range, then
   **افزودن به صف** to write it. `POST /api/crawl/enqueue` writes `CrawlJob` rows only — it never
   calls TSETMC, and job keys match `crawler plan`, so queueing the same range twice adds nothing.
   Re-queued `DAILY_HISTORY` jobs that had already finished are re-queued for a refresh, because one
   response carries a contract's whole history — and a daily job that runs online always asks the
   site again, so the refresh really picks up the newest trading day.
2. Have a worker running. `npm run dev` already starts one next to the web app; the alternatives are
   `docker compose --profile crawl up -d crawler` or `caffeinate -i npm run crawler -- work` — run
   exactly one of them, since each worker is a separate rate-limited client.
   A container reads no `.env`, so compose forwards `CRAWL_SCHEDULE` (and the delay/disk/start-date,
   plus the raw/log/export directories, which are mounted so the page can read the crawl log); if the
   schedule line is missing the worker silently uses the overnight default and idles with
   «در انتظار پنجره زمانی». Recreate it after changing any of them.
3. Press **شروع خزش** (or **توقف خزش**) on the same page. That writes `CrawlControl.desiredState`; the worker polls it every few seconds.
4. Watch **پوشش داده** on the same page: a Jalali calendar of the trading days, one month at a time.
   Each day is marked fully covered, partial, queued, waiting for the cleaner or not crawled at all —
   grey cells are days the daily bars do not know (a holiday, or a history nobody fetched yet).
   Click a day for its counts (contracts traded, tick files stored, cleaned, still queued). The
   calendar, not the queue count, is the honest answer to "what is still missing".

The worker cleans and builds candles for the days it fetched by itself once the queue drains
(`--no-post` to skip), then re-plans the ticks for that range, because a tick job needs a daily bar to
prove the contract traded and those may have landed after the range was queued. It also repairs, at
startup, any day a previous run fetched but never finished cleaning — stopping the worker between its
last fetch and the drain leaves exactly that, and no later drain would look at those files again.
It also queues history for contracts the registry has but never fetched, and links newly listed contracts to their
underlying — a discover day names contracts without the underlying code, so only that pass makes them
visible to the chain, instrument and quality pages. A tick file the site answered empty on a day its
own daily bar says traded is queued once more (at most three attempts), because that answer is
transient: the same URL served the full history later. `crawl` repeats that finish-and-re-plan until it
adds nothing, so a crawl ends with data the site can actually read.

The cleaner drops trades the exchange marks canceled (counted as `rejected.canceled`) instead of storing
them: the site's daily `tradeCount` excludes canceled trades, so a tick series that keeps them can never
agree with it. `docs/06-cleaning-quality.md` has the measurement — `rows − canceled == dailyTradeCount`
on 42 of 43 non-empty backfill days.

The page cannot bypass the guards: a blocked, disk-low or market-hours worker stays stopped however
many jobs the form queues, and `--ignore-market-hours` is deliberately not exposed in the UI.

A live one-day discover is safe: `npm run crawler -- discover --from 2023-06-14 --to 2023-06-14`. Do not start the 1402–1403 walk before the disk estimate in `docs/measurements.md` is reviewed.

## Seed dataset

`fixtures/seed/` (380 KB, committed) is a real slice of the crawl database: 1 underlying, the 6 busiest contracts, 2 days (2026-10-14, 2026-10-17), 256 daily bars, 626 ticks, 721 candles, 183 quality rows. Keys are natural (`insCode`, dates), never numeric ids, so it loads into any database.

- `npm run seed` — load it. Upserts by natural key and never deletes, so running it against a crawled database is safe.
- `npm run seed:export` — regenerate `fixtures/seed/` from the current `DATABASE_URL`.

## Data directory

- `data/raw/` — gzipped HTTP responses, source of truth (gitignored)
- `data/raw/<insCode>/<yyyy>/<mm>/<dd>.json.gz` for ticks, `data/raw/daily/<insCode>/…` for daily history
- `RAW_DATA_DIR` may point at an external SSD
- `fixtures/` — committed small samples used by `--offline` and by the seed
- The database is a rebuildable derivative, except the job queue and the instrument registry

## Disk

Measured on the first real slice (20 requests, 12 tick responses): **647 B gzipped per tick response** (range 312–1,809), ~10.3 KB uncompressed. Extrapolated to the full option universe: ~226,000 requests, ~29 h of polite crawling, ~146 MB gzipped raw, ~2.3 GB uncompressed. Numbers, caveats and the Lighthouse/first-load measurements are in `docs/measurements.md`.

Building the Docker images transiently needs about 5 GB of build cache — on this machine a
`docker compose up --build` took free space from 14 GB to 9.4 GB, under the crawler's own 10 GB guard.
`docker builder prune -f` gives it back. Do image builds when there is headroom, and not immediately
before starting a long crawl.

Docker Desktop's disk image grows and does not shrink; set a limit in Docker Desktop → Settings → Resources.

## Reproducibility

Verified 2026-10-27 in an isolated Compose project with its own empty volume: `up --build` →
migrations → `--profile seed run --rm seed` → all five data routes HTTP 200 in 0.01–0.115 s, `/api/chain`
and `/api/stream` returning real seeded rows. Procedure and results: `docs/10-local-setup-mac-docker.md`.

## Verification

```bash
npm run typecheck && npm run lint && npx prettier --check src && npm run test && npm run build
```

222 tests in 32 files. The database-backed ones skip when no local Postgres is reachable, so a run without the stack reports the same total with some skipped rather than failing. Tests use a local mock server and throwaway databases only — no TSETMC traffic in tests or CI, per `docs/00-ai-instructions.md`.

## Links

- Docs: `docs/` (start with `docs/00-ai-instructions.md`; roadmap in `docs/11-roadmap.md`; measurements in `docs/measurements.md`; demo script and report outline in `docs/13-demo-and-report.md`), and the same files inside the app at `/docs`
- API cookbook: `/cookbook` in the running app — every endpoint, its parameters, its response shape and a try-it panel (`src/lib/cookbook.ts` is the catalogue it is generated from)
- Versioned API: all endpoints are reachable under `/api/v1/*`; the OpenAPI 3.1 document is at `/openapi.json` (also `/api/v1/openapi.json`), generated from the same catalogue
- Quality exports: `data/exports/quality-summary.md` and `quality-gaps.csv` currently cover **1403 onward** (`npm run crawler -- quality --from 2024-03-20`); 1402 and earlier are deliberately excluded from these files
- Code map: `graphify-out/` (committed knowledge graph — `graphify query "<question>"` to explore, `graphify update .` after code changes)
- GitHub: _add the repository URL_
- Trello: _add the board URL_

## AI usage disclosure

This project was built with the help of AI coding assistants (Qoder Desktop agent, plus Cursor earlier in the course setup). They were used for scaffolding, code generation, and tests. All code is reviewed by the student and must be explainable in the oral defense. Prompts and instructions used are in `docs/`.

## Known gaps

- Course said 25 underlyings. Option-watch on 18 Oct 2026 listed 18; union with the 2026-10-17 discover day is **26** (kept as-is).
- Step 8 (the real 1404 crawl) has not been run; only a 20-request politeness/throughput probe is on disk.
- `clean` reports **233 MISSING_RAW days**: daily history exists for far more days than ticks were crawled for, which is expected until Step 8.
- Offline `info` only has four saved `GetInstrumentInfo` bodies; other contracts get identity from the discover/watch rows until a live `info` run.
- Mobile Lighthouse LCP is 2.8–2.9 s on the emulated slow 4G profile, above the docs/08 target of 2.5 s. It is a webfont-repaint cost on the first Persian text paint, not a script problem (desktop LCP is 0.54–0.60 s). INP is not a lab metric and was not measured.
- “Unified sequence” (chain / stream) definitions still need TA confirmation.
