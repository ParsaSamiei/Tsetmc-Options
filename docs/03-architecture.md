# Architecture

## Components and data flow

```
 TSETMC (remote)
      │  HTTPS, ≤8 req/s (default 6), sequential
      ▼
 ┌──────────────┐   discover / daily / ticks jobs   ┌───────────────┐
 │  crawler CLI │ ────────────────────────────────▶ │  PostgreSQL   │
 │ (Node + TS)  │ ◀──────────── CrawlJob queue ──── │  (Docker)     │
 └──────┬───────┘                                   └───────▲───────┘
        │ writes gzip files, unchanged                      │ Prisma / COPY
        ▼                                                   │
 data/raw/…  (source of truth, on disk)                     │
        │ read by                                            │
        ▼                                                   │
 ┌──────────────┐  parse, validate, sort, UTC, quality      │
 │  cleaner CLI │ ──────────────────────────────────────────┘
 └──────────────┘   → Tick, QualityReport, Candle tables
                                                   ┌────────────────────┐
 Next.js (route handlers + React UI) ◀── Prisma ── │ same PostgreSQL    │
 Persian RTL pages, charts, quality dashboard      └────────────────────┘
```

Key principle: **raw files are the source of truth; the database is a rebuildable derivative** (except
the job queue and registry, which record crawl progress). If the cleaning logic changes, rerun the
cleaner on the raw files; never re-crawl.

## Crawl control from the web UI

The crawler runs as a separate long-lived **worker process** (`npm run crawler -- work`), not inside
Next.js. The web UI never starts or kills processes. It only writes a **desired state**
(`RUNNING` / `PAUSED`) into a one-row `CrawlControl` table. The worker polls that row every few
seconds, obeys it, and writes a **heartbeat** plus its current state. If the heartbeat is older than
30 seconds the UI shows "worker not running" with the command to start it. This keeps the web app
simple and the crawler restartable. Details in `05-crawler.md` and `07-backend-api.md`.

## Repo layout (single package, no workspaces)

```
tsetmc-options/
├── docs/                      # these docs + api-findings.md
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/                       # Next.js app (App Router)
│   ├── app/
│   │   ├── layout.tsx         # <html lang="fa" dir="rtl">
│   │   ├── page.tsx           # dashboard / overview
│   │   ├── instruments/       # list + [id] detail
│   │   ├── quality/           # data-quality dashboard
│   │   ├── crawl/             # crawl status + start/pause control
│   │   └── api/               # route handlers (see 07)
│   ├── components/
│   └── lib/                   # shared by web AND crawler:
│       ├── db.ts              #   Prisma client singleton
│       ├── time.ts            #   Tehran↔UTC, Jalali formatting helpers
│       ├── parse.ts           #   raw JSON → typed ticks (pure functions)
│       └── env.ts             #   validated environment variables (zod)
├── crawler/
│   └── src/
│       ├── cli.ts             # entry: discover | info | daily | plan | crawl | work | clean | quality | candles | status
│       ├── http.ts            # fetch with headers, timeout, rate limiter
│       ├── queue.ts           # CrawlJob claim/complete/fail
│       ├── rawStore.ts        # gzip write/read, sha256, atomic rename
│       ├── discover.ts  daily.ts  ticks.ts  clean.ts  quality.ts  candles.ts
│       └── guards.ts          # disk guard, Tehran market-hours guard, circuit breaker
├── fixtures/                  # small real API responses + small seed data
├── data/                      # gitignored: raw/ (gzip), exports/
├── Dockerfile.web  Dockerfile.crawler
├── docker-compose.yml
├── .env.example
└── README.md
```

The crawler imports from `src/lib` through a path alias. Keep `src/lib` free of Next.js-specific
imports so both sides can use it.

## Tech choices

| Concern          | Choice                                                          | Why                                                                                          |
| ---------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Web              | Next.js App Router, React, TypeScript                           | already known; route handlers give the API in the same app                                   |
| ORM              | Prisma                                                          | known; used by web and crawler; migrations                                                   |
| DB               | PostgreSQL in Docker                                            | required by course Docker setup; handles tens of millions of rows                            |
| Bulk tick insert | `pg` + `pg-copy-streams` (`COPY`)                               | Prisma `createMany` is too slow for tens of millions of rows; use Prisma for everything else |
| Crawler language | TypeScript/Node 22+, built-in `fetch`                           | I/O-bound at 6 req/s, so Python gives no speed gain; one language, shared schema             |
| Validation       | `zod`                                                           | env vars, API query params, and raw-response shape checks                                    |
| Tests            | Vitest                                                          | fast, TS-native                                                                              |
| Charts           | `lightweight-charts` (candles/ticks), `recharts` (quality bars) | canvas charts handle many points; keep dependency count small                                |
| Styling          | Tailwind CSS (logical properties for RTL)                       | fast to build, RTL-friendly                                                                  |
| Gzip / hashing   | Node built-ins `zlib`, `crypto`                                 | no extra dependency                                                                          |

Where processes run during development: **Postgres in Docker; web (`npm run dev`) and crawler run
directly on macOS** for speed and easy debugging. For the final deliverable, `docker-compose.yml`
runs everything (db, migrate, web, optional crawler/seed profiles).

## Disk budget (critical: < 50 GB free)

All numbers below are **rough estimates to be replaced by measurements** after the first few
thousand responses (Step 4 requires this measurement before the full crawl).

| Item                   | Rough size per tick row           | 100M ticks | 300M ticks |
| ---------------------- | --------------------------------- | ---------- | ---------- |
| Postgres `Tick` heap   | ~40–50 B                          | ~4–5 GB    | ~12–15 GB  |
| Primary-key index      | ~30–40 B                          | ~3–4 GB    | ~9–12 GB   |
| Raw gzip JSON          | ~20–40 B (JSON compresses ~8–10×) | ~2–4 GB    | ~6–12 GB   |
| Candles + other tables | small                             | <1 GB      | ~1–2 GB    |

So **1404 only** plausibly fits comfortably; **all of 1402–1405** (required for the Excellent goal)
may approach 25–40 GB and might not fit alongside Docker overhead on a < 50 GB budget. Because the
goal needs the full range, disk is a **decision gate**, not an afterthought. Rules:

1. Crawl **1404 first**; measure bytes per tick (raw and DB) on the real data; extrapolate to the
   full 1402–1405 range **before** starting 1403/1402. **Disk gate**: if projected raw + DB size
   exceeds ~35 GB (keeping headroom), pick a mitigation _before_ continuing: first choice an
   **external SSD** for `RAW_DATA_DIR` (and, if needed, the Postgres volume); otherwise load and
   verify one year at a time and keep older years as raw + quality rows only, and say so in the
   report. Record the decision here.
2. The `Tick` table uses its **primary key as its only index** (no second index) to save space.
3. Use the smallest sensible column types (`Int`, `Timestamptz`); no JSON column on `Tick`.
4. Raw files are stored gzipped; the cleaner never writes uncompressed copies to disk.
5. Docker Desktop for Mac stores everything in one virtual disk image that **grows but does not
   shrink automatically**. Set its disk limit deliberately (see `10-local-setup-mac-docker.md`).
6. Crawler **disk guard**: refuse to start/continue if free space < `MIN_FREE_DISK_GB` (default 10).
7. If it gets tight: keep raw files, drop and later rebuild `Tick` for old years; or store old
   years' candles only. Document any such decision in the report.
8. An external SSD for `data/raw` is a valid escape hatch: set `RAW_DATA_DIR` in `.env`.

## Configuration (environment variables)

Validated at startup with zod in `src/lib/env.ts`. Documented in `.env.example` (see
`10-local-setup-mac-docker.md`).
