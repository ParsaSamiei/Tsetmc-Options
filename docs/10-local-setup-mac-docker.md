# Local Setup (macOS + Docker)

Everything runs on one MacBook. Development mode: **Postgres in Docker, web and crawler directly on
macOS**. Final deliverable mode: **everything in Docker Compose**.

## Prerequisites

- macOS with Docker Desktop installed and running
- Node.js (current LTS; use `nvm` and the repo's `.nvmrc`)
- Git, a GitHub account
- Free disk space: aim for **at least 20 GB free after the 1404 crawl** and never below 10 GB
  (crawler guard). You have under 50 GB total for data; see `03-architecture.md`.

## Disk setup (do this before the big crawl)

1. **Docker Desktop disk image**: in Docker Desktop → Settings → Resources, set the virtual disk
   limit deliberately (e.g. 30–40 GB, not the largest default). The image **grows and does not shrink
   automatically**, so a runaway database can eat your whole disk.
2. Keep `data/raw/` (gzip files, source of truth) on the **host disk** (outside Docker). Choose the
   location with `RAW_DATA_DIR`; an external SSD is a valid option.
3. Monitor regularly:
   - `df -h /` (free space)
   - `du -sh data/raw` (raw size)
   - `docker system df` (Docker usage)
   - SQL: `SELECT pg_size_pretty(pg_total_relation_size('"Tick"'));`
4. Rule: before starting a crawl slice, estimate its size from measured bytes/tick (see `05`).

## Environment variables (`.env.example`)

```
# database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/tsetmc?schema=public
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=tsetmc

# data
RAW_DATA_DIR=./data/raw
MIN_FREE_DISK_GB=10

# crawler
TSETMC_BASE_URL=https://cdn.tsetmc.com
REQUEST_DELAY_MS=167        # 6 req/s; never below 125 (the measured 8 req/s ceiling)
REQUEST_TIMEOUT_MS=20000    # uniform budget for the one-shot discover/info/daily commands
REQUEST_TIMEOUT_FIRST_MS=3000  # first attempt aborts early; hangs are server stalls
REQUEST_TIMEOUT_RETRY_MS=5000  # retry budget: large files are fast (p99 459 ms); cut stall time
MAX_ATTEMPTS=6
CRAWL_START_DATE=2023-03-21 # start of 1402; first crawl pass uses 2025-03-21 (1404)
CRAWL_SCHEDULE=22:00-07:00,13:00-18:00  # laptop local time windows; empty = always
                                       # this machine runs it empty: the crawl is started by hand

# web
NEXT_PUBLIC_APP_NAME=tsetmc-options
```

In Docker Compose the `DATABASE_URL` host is the service name `db`, not `localhost`.

## Docker Compose services

| Service   | Purpose                                                                             | Profile |
| --------- | ----------------------------------------------------------------------------------- | ------- |
| `db`      | PostgreSQL (pinned version), named volume, healthcheck, tuned memory (below)        | default |
| `migrate` | one-shot: `prisma migrate deploy`                                                   | default |
| `web`     | Next.js production build, waits for `migrate`                                       | default |
| `seed`    | one-shot: loads `fixtures/seed/` into the DB                                        | `seed`  |
| `crawler` | crawler worker (`work`) image, raw dir mounted from host, `restart: unless-stopped` | `crawl` |

A container never reads `.env` by itself — Compose only uses it to substitute `${...}` in this file.
The `crawler` service therefore forwards `CRAWL_SCHEDULE`, `REQUEST_DELAY_MS`, `MIN_FREE_DISK_GB` and
`CRAWL_START_DATE` explicitly. This matters: unset, the worker falls back to the overnight default in
`src/lib/env.ts` and sits in `IDLE_SCHEDULE` («در انتظار پنجره زمانی») even though your `.env` says the
schedule is empty. The container also runs in UTC, so windows meant in _laptop_ time would land
somewhere else. After editing these, `docker compose --profile crawl up -d crawler` recreates it.

Commands:

```bash
docker compose up --build                      # db + migrate + web (published on 127.0.0.1:3000 only)
docker compose --profile seed run --rm seed    # load the small fixture dataset
docker compose --profile crawl run --rm crawler crawl --limit 200
docker compose --profile crawl up -d crawler   # keep the worker up so the /crawl buttons do something
```

### Postgres memory tuning (2026-11-20)

The database grows past 16 GB, but the stock image keeps only 128 MB in `shared_buffers`, so every
page touching a different contract re-reads from disk. The `db` service therefore starts postgres
with `shared_buffers=1GB`, `effective_cache_size=3GB`, `work_mem=16MB`, `maintenance_work_mem=256MB`,
`random_page_cost=1.1` and `effective_io_concurrency=200` (SSD), sized for the Docker Desktop VM's
default 4 GB of RAM. If you raise the VM memory in Docker Desktop → Settings → Resources, raise
`shared_buffers` to ~25% of it and `effective_cache_size` to ~75%. `pg_stat_statements` is preloaded
and installed by migration `0004`, so slow queries can be ranked with:

```sql
SELECT calls, mean_exec_time::int AS mean_ms, left(query, 80)
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 15;
```

Changing these flags recreates the `db` container (`docker compose up -d db`); the data lives on
the `pgdata` volume and is untouched.

## Seed (implemented)

`fixtures/seed/` is a real slice of the crawl database (1 underlying, the 6 busiest contracts, 2
days, 626 ticks, 721 candles, 256 daily bars, 183 quality rows; 380 KB, committed). It is keyed by
`insCode` and ISO dates — never by numeric ids — so it loads into any database.

```bash
docker compose --profile seed run --rm seed   # inside Docker
npm run seed                                  # on the host, against DATABASE_URL
npm run seed:export                           # rebuild fixtures/seed/ from the current DB
```

`npm run seed` upserts by natural key and never deletes, so re-running it is idempotent and running
it against a crawled database is safe. Verified against a throwaway database (`migrate deploy` then
`seed`, then `seed` again: 0 new rows).

The `seed` service builds from `Dockerfile.crawler` and waits for `migrate` to complete, so
`--profile seed run` on a fresh clone needs no other step.

Note: `next.config.ts` uses `output: "standalone"` for the `web` image, and Next rejects `next start`
in that mode — so `npm start` fails locally. Use `npm run dev`, or run the production build with
`node .next/standalone/server.js` after copying `.next/static` and `public` into `.next/standalone`.

Postgres on a laptop: keep default-ish settings; for bulk loads it is acceptable to raise
`maintenance_work_mem` and temporarily relax `synchronous_commit` (data is rebuildable from raw). Do
not disable `fsync`. Document any tuning in this file.

## Daily development workflow

```bash
docker compose up -d db          # only the database
npx prisma migrate dev           # apply/create migrations
npm run dev                      # web on http://localhost:3000
npm run crawler -- status        # crawler CLI on the host
```

## Long crawls on a MacBook

```bash
caffeinate -i npm run crawler -- work
```

Then press **شروع خزش** on the `/crawl` page, or launch with `--autostart` to skip the click. The
worker idles outside `CRAWL_SCHEDULE` windows and during the Tehran 09:00–12:30 window, so it can
stay running all the time while only crawling when allowed. On this machine `CRAWL_SCHEDULE` is empty
— the windows were dropped because a human presses the buttons — so only the market-hours blackout and
the 125 ms floor (8 req/s) hold the worker back.

The queue itself no longer needs the CLI: `/crawl` → **افزودن کار به صف** takes a date range and the job
kinds, previews the counts and the ETA, then writes the rows. Nothing is fetched until a worker is
running and the desired state is RUNNING.

- Keep the Mac plugged in; `caffeinate -i` prevents idle sleep. Closing the lid still sleeps the Mac
  unless it is in clamshell mode (power + external display), so leave the lid open or use that mode.
- Turn off automatic OS updates/restarts during the crawl window.
- If the process dies or the Mac sleeps, simply rerun `crawl`: the queue resumes.
- Watch the first hours of any new run: request rate, failure rate, free disk.

## Reproducibility check (Step 9/10) — run 2026-10-27, passed

Spec: from a clean clone, `cp .env.example .env`, `docker compose up --build`, run the seed, open
`http://localhost:3000`, see seeded contracts, charts and the quality page. Pinned image versions, no
secrets in Git.

What was actually run, because the crawl database on this Mac must not be touched: the same
`docker-compose.yml` under a **separate Compose project** (`-p tsetmc_repro`) with a copy that remaps
only two host ports (db 5434, web 3100) and points `build.context` at the repo — a second compose file
in `/tmp` needs an absolute context, since relative contexts resolve against the compose file. That
project gets its own empty volume, so nothing in the real stack is reachable from it.

| Step                                                | Result                                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `up --build` (db, migrate, web)                     | images built, migrations applied to the empty volume, `web` up on 127.0.0.1:3100              |
| `/api/health`                                       | `{"ok":true,"db":true}`                                                                       |
| `--profile seed run --rm seed`                      | `seeded 1 underlyings, 6 contracts, 256 daily bars, 626 ticks, 721 candles, 183 quality rows` |
| `/`, `/instruments`, `/quality`, `/chain`, `/crawl` | HTTP 200, 0.01–0.11 s, real content                                                           |
| `/api/instruments/{id}/ticks`                       | rows + `nextCursor`; `/days` reports both seeded dates `OK`                                   |
| `/api/chain`, `/api/stream`                         | real strikes and merged tick streams from the seed data                                       |
| missing required params                             | `{"error":"Invalid request","details":[…]}` — validation works as designed                    |
| teardown                                            | `down -v --rmi local`, then `builder prune` — back to 1 image / 1 volume                      |

**First attempt failed, and the failure was a real bug**: `npm run build` inside `Dockerfile.web`
prerendered the pages (they had `export const revalidate = 300`), which needs a database — and no
database is reachable during an image build. It only worked on the host because the host has
`localhost:5432` up. The five data pages now declare `export const dynamic = "force-dynamic"`, so they
render per request; `/crawl` stays static (it fetches client-side) and every route handler was already
dynamic in Next 15.

**Disk cost, worth knowing before Step 8**: the build took free space from 14 GB to 9.4 GB — below the
crawler's own 10 GB guard — because of ~4.9 GB of build cache plus image layers. `docker builder prune
-f` brought it back to 13 GB. Do image builds on a day with headroom, and never immediately before
starting a long crawl.

## Troubleshooting

| Symptom                             | Likely cause / fix                                                |
| ----------------------------------- | ----------------------------------------------------------------- |
| Prisma cannot connect from host     | DB not running, or `localhost` vs `db` host mixed up              |
| Docker disk full / Mac low on space | check `docker system df`; prune; lower data scope; raw dir on SSD |
| Crawler stops overnight             | Mac slept; use `caffeinate -i`; rerun `crawl`                     |
| Crawler stops with BLOCKED message  | site blocking; do not retry aggressively; inform mentor           |
| Slow file I/O in containers         | run the crawler on the host; avoid bind-mounting huge dirs in dev |
| Wrong times in data                 | check `hEven` padding and the +03:30 conversion tests             |
