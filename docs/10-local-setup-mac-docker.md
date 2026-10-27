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
REQUEST_DELAY_MS=500        # never below 500
REQUEST_TIMEOUT_MS=20000
MAX_ATTEMPTS=6
CRAWL_START_DATE=2023-03-21 # start of 1402; first crawl pass uses 2025-03-21 (1404)
CRAWL_SCHEDULE=22:00-07:00,13:00-18:00  # laptop local time windows; empty = always

# web
NEXT_PUBLIC_APP_NAME=tsetmc-options
```

In Docker Compose the `DATABASE_URL` host is the service name `db`, not `localhost`.

## Docker Compose services

| Service   | Purpose                                                                             | Profile |
| --------- | ----------------------------------------------------------------------------------- | ------- |
| `db`      | PostgreSQL (pinned version), named volume, healthcheck                              | default |
| `migrate` | one-shot: `prisma migrate deploy`                                                   | default |
| `web`     | Next.js production build, waits for `migrate`                                       | default |
| `seed`    | one-shot: loads `fixtures/seed/` into the DB                                        | `seed`  |
| `crawler` | crawler worker (`work`) image, raw dir mounted from host, `restart: unless-stopped` | `crawl` |

Commands:

```bash
docker compose up --build                      # db + migrate + web (published on 127.0.0.1:3000 only)
docker compose --profile seed run --rm seed    # load the small fixture dataset
docker compose --profile crawl run --rm crawler crawl --limit 200
```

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

Then press **Start** on the `/crawl` page, or launch with `--autostart` to skip the click. The
worker idles outside `CRAWL_SCHEDULE` windows and during the Tehran 09:00–12:30 window, so it can
stay running all the time while only crawling when allowed.

- Keep the Mac plugged in; `caffeinate -i` prevents idle sleep. Closing the lid still sleeps the Mac
  unless it is in clamshell mode (power + external display), so leave the lid open or use that mode.
- Turn off automatic OS updates/restarts during the crawl window.
- If the process dies or the Mac sleeps, simply rerun `crawl`: the queue resumes.
- Watch the first hours of any new run: request rate, failure rate, free disk.

## Reproducibility check (Step 9)

From a clean clone: `cp .env.example .env`, `docker compose up --build`, run the seed, open
`http://localhost:3000`, see seeded contracts, charts, and the quality page. Pinned image versions,
no secrets in Git.

## Troubleshooting

| Symptom                             | Likely cause / fix                                                |
| ----------------------------------- | ----------------------------------------------------------------- |
| Prisma cannot connect from host     | DB not running, or `localhost` vs `db` host mixed up              |
| Docker disk full / Mac low on space | check `docker system df`; prune; lower data scope; raw dir on SSD |
| Crawler stops overnight             | Mac slept; use `caffeinate -i`; rerun `crawl`                     |
| Crawler stops with BLOCKED message  | site blocking; do not retry aggressively; inform mentor           |
| Slow file I/O in containers         | run the crawler on the host; avoid bind-mounting huge dirs in dev |
| Wrong times in data                 | check `hEven` padding and the +03:30 conversion tests             |
