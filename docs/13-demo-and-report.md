# Demo script and report outline (Step 11)

For the Nov 11 presentation. Everything here is what the repository actually does today — no
aspirational claims. Numbers come from `measurements.md`; gaps come from the README's known-gaps list.

## Demo setup (do this before the audience arrives)

```bash
docker compose up -d db          # database only; the app runs on the host
npm run dev                      # http://localhost:3000
```

Have a second terminal open, already `cd`-ed into the repo, with `npm run crawler -- status` ready to
run. Zoom the browser to 125 % or more. If the network is unreliable in the room, everything in this
script works offline: no demo step calls TSETMC.

On a fresh database, load the seed first: `npm run seed` (6 contracts, 2 days, 626 ticks, 721 candles).

## Demo script (about 6 minutes)

| #   | Say                                                                                                                          | Do                                                                                              | Why it proves something                                                                                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | "This is a local platform for TSETMC option tick data — crawler, storage, cleaner, and a read-only Persian UI. No login."    | `docker compose up --build` output already visible; open the app                                | The whole stack is one command.                                                                                                                                               |
| 2   | "First it discovers instruments. These are the real registry counts."                                                        | `npm run crawler -- status`                                                                     | 905 instruments, 46 underlyings, 44 daily-bar dates — from a real discover run, not a hand-written list.                                                                      |
| 3   | "It plans work before doing work: only days that actually traded become tick jobs."                                          | `npm run crawler -- plan --dry-run`, then the same range in the `/crawl` form                   | The planner output is the crawl-size estimate; this is where the 226,000-request number comes from. The page runs the identical planner and shows a preview before it writes. |
| 4   | "One polite crawl slice, 20 requests, 2 per second, never during Tehran market hours."                                       | Show `measurements.md` or `/crawl`                                                              | 12/12 jobs `DONE`, 128.7 req/min, 647 bytes gzipped per tick response.                                                                                                        |
| 5   | "Raw responses are the source of truth. The database is rebuildable."                                                        | `ls data/raw/<insCode>/2026/10/`                                                                | Gzip files, one per contract-day.                                                                                                                                             |
| 6   | "The cleaner validates and writes ticks with `COPY`, and it records what it could not do."                                   | `npm run crawler -- clean --from 2026-10-14 --to 2026-10-17`                                    | 626 ticks in, 1 duplicate rejected, and 233 `MISSING_RAW` days reported honestly.                                                                                             |
| 7   | "Now the data."                                                                                                              | `/` → `/instruments` → a contract page                                                          | Overview numbers, filterable list, chart.                                                                                                                                     |
| 8   | "Candles come from the ticks, at four timeframes, in Tehran time, in Persian digits."                                        | On a contract page, click M1 → M5 → M15 → H1                                                    | Derived data, correct timezone handling (the hardest parsing bug in the project: `hEven` is `yyyymmddhhmmss`).                                                                |
| 9   | "Quality is a first-class page, not a log file."                                                                             | `/quality`                                                                                      | Coverage and mismatch flags per contract-day, with Persian explanations of what each flag means.                                                                              |
| 10  | "The chain query is the option chain across strikes for one underlying on one expiry."                                       | `/chain`                                                                                        | The Step 9 "unified sequence" work; say plainly that the definition still needs TA confirmation.                                                                              |
| 11  | "And the crawl is controllable from the UI, because a laptop crawl runs for hours — the page queues work, it never fetches." | `/crawl` — queue a range (preview, then add), read the panel; optionally press Pause then Start | `CrawlControl` row + heartbeat; the worker is a separate process, so the buttons cannot make it fetch.                                                                        |
| 12  | "Phone, both themes."                                                                                                        | DevTools → 360 px; then switch the OS theme to light                                            | 36 screenshots were reviewed; no horizontal scroll at any width.                                                                                                              |

Close with the three things you did not do: the full 1404 crawl (Step 8, waiting on the disk
decision), 1403/1402 coverage, and the unified-sequence definitions.

## Architecture, as built

```
                        ┌──────────────────────────────────────────────┐
TSETMC  ──HTTP──▶  crawler/src  (cli, discover, daily, plan, runJob,   │
                                   worker, work, clean, candles, ticks)│
                        └───────────────┬──────────────────────────────┘
                                        │ writes
                                 data/raw/**/*.gz        ┌─────────────────────────┐
                                        │ reads          │  src/lib  (shared:       │
                                        ▼                │  parse, clean, plan,    │
                                   PostgreSQL ◀──────────┤  queue, guards, dates,  │
                                   (Tick, DailyBar,      │  jalali, tsetmc, db)    │
                                    Candle, Quality,     └─────────────────────────┘
                                    Instrument, Job,             ▲
                                    CrawlControl)                │ imports (one way)
                                        ▲                        │
                                        │ Prisma                 ┌┴────────────────────────┐
                                   src/app + src/components ◀────┘  web never imports       │
                                   (server components, 6 routes,    from crawler/           │
                                    3 client islands, /api/*)                              │
                                                                                           ┘
```

The dependency rule is one-directional and it is the answer to "why is there no duplicated parsing":
the crawler's format knowledge (`parse.ts`, `clean.ts`, `plan.ts`, `dates.ts`, `jalali.ts`, `tsetmc.ts`)
lives in `src/lib`, the crawler imports it via `@/lib/*`, and nothing under `src/app` or
`src/components` may import from `crawler/`.

## Report outline (6–8 pages)

1. **Problem and scope** (0.75 p) — TSETMC publishes option tick data but keeps about 5 months of
   history; Phase 1 needs 1402 onward for 25 underlyings. Out of scope: Phase 2 AI research, any
   authentication, any write action on the exchange.
2. **Data source and endpoint discovery** (1 p) — the 4 undocumented `postOption*` endpoints found by
   probing the site's own bundles, the `hEven`/`hLck` field table, the empty-day response shape, and the
   discovery protocol from `02-tsetmc-api.md`. State which fields are guesses and which are observed.
3. **Architecture** (1 p) — the diagram above plus the two storage roles: gzip raw as source of truth,
   Postgres as a rebuildable derivative (except the registry and the job queue).
4. **Crawler** (1.25 p) — queue/backoff/circuit breaker, the four guards (disk ≥ 10 GB, Tehran market
   hours, local schedule windows, polite 6 req/s default / 8 req/s measured ceiling), resume after sleep, and the human-approval rule on a
   block. Include the measured rate table.
5. **Cleaning and quality** (1.25 p) — validation rules, `COPY` bulk load, duplicate rejection, the
   `QualityReport` flags and what each means, and the honest 233 `MISSING_RAW` days.
6. **Storage numbers and cost** (0.75 p) — bytes per tick response, the 1404 extrapolation (226,000
   requests, ~29 h, 146 MB gzipped), and the disk gate for 1403/1402.
7. **Derived data and API** (1 p) — candle builder, chain and stream queries, last-known-premium, the
   read endpoints with their caps and validation, and the no-`COUNT(*)`-on-`Tick` rule.
8. **UI and measurements** (1 p) — RTL/Persian-digit decisions, skeletons, the two themes, Lighthouse
   (desktop 100, mobile 95–96 with the webfont-LCP caveat), first-load JS 102–113 kB.
9. **Limitations and future work** (0.5 p) — the known-gaps list verbatim, plus Phase 2 hooks.

Appendix: `docs/` as the engineering log, the AI usage disclosure, and the test output (143 tests).

## Rehearsal: one line per file

The exam may ask you to open any file and say what it is for. These are the answers.

| File                                                         | One line                                                                                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `crawler/src/cli.ts`                                         | Flag parsing and the 12 subcommands; prints JSON, no formatting logic.                                                                      |
| `crawler/src/discover.ts`, `info.ts`, `registry.ts`          | Build the instrument registry: option watch per day, contract identity, upsert by `insCode`.                                                |
| `crawler/src/daily.ts`                                       | Daily history per contract, saved raw and parsed into `DailyBar`.                                                                           |
| `crawler/src/runJob.ts`, `worker.ts`, `work.ts`              | Execute one job (fetch → gzip → mark), loop with heartbeat, schedule and breaker; `work` daemon.                                            |
| `crawler/src/clean.ts`, `ticks.ts`, `copy.ts`                | Raw → validated ticks → `COPY` into `Tick`; `copy.ts` is the Postgres text-format writer.                                                   |
| `crawler/src/candles.ts`                                     | Ticks → M1/M5/M15/H1 candles, bucketed in Tehran time.                                                                                      |
| `crawler/src/http.ts`, `errors.ts`, `mockServer.ts`          | Rate-limited fetch with backoff and the error taxonomy; mock server for tests.                                                              |
| `crawler/src/rawStore.ts`, `fixtureStore` in `registry.ts`   | Gzip file layout and read-back; fixtures for `--offline`.                                                                                   |
| `src/lib/parse.ts`                                           | Every TSETMC field name → typed row; the only place that knows `hEven`, `pAct`, etc.                                                        |
| `src/lib/time.ts`, `dates.ts`, `jalali.ts`                   | `hEven` → UTC instant at +03:30 with no DST; Jalali ↔ Gregorian; trading-day walks.                                                        |
| `src/lib/guards.ts`, `schedule.ts`, `backoff.ts`             | Disk/market-hours/block checks, the crawl window parser, exponential backoff with jitter.                                                   |
| `src/lib/queue.ts`                                           | Job claims with `SKIP LOCKED`, retries, terminal states, and the planner both the `plan` CLI and `/api/crawl/enqueue` call.                 |
| `src/lib/control.ts`, `crawlLog.ts`                          | The single-row `CrawlControl` (desired state, heartbeat, breaker) and the log tail the UI reads.                                            |
| `src/lib/queries/*`                                          | Every SQL the web runs: overview (no `COUNT(*)` on `Tick`), instruments, ticks by cursor, candles, chain, quality, crawl status.            |
| `src/lib/apiSchemas.ts`, `api.ts`, `handlers.ts`             | Zod validation for query params, the shared response envelope, and the route wrapper.                                                       |
| `src/lib/classify.ts`, `underlying.ts`                       | Instrument → option/underlying; the 26-underlying union and linking by `fromSName`.                                                         |
| `src/lib/fa.ts`                                              | Every Persian string in one table, keyed by domain concept.                                                                                 |
| `src/app/api/*`                                              | Read endpoints plus the two writes: `/api/crawl/control` (start/pause/clear-block), `/api/crawl/enqueue` (queue a range) and `/api/health`. |
| `src/app/*`                                                  | 6 routes, server components, `loading.tsx` skeletons per segment.                                                                           |
| `src/components/PriceChart.tsx`                              | The only chart code: lightweight-charts, host-gated, overlay volume, Tehran-formatted axis.                                                 |
| `src/components/CrawlPanel.tsx`                              | Start/pause and the live status panel; the only write action in the UI.                                                                     |
| `scripts/seed.ts`, `seedExport.ts`                           | Load `fixtures/seed/` by natural key (idempotent) / regenerate it from a real database.                                                     |
| `docker-compose.yml`, `Dockerfile.web`, `Dockerfile.crawler` | db + migrate + web by default; `seed` and `crawl` behind profiles.                                                                          |

## Likely questions and the honest answers

- **"Is this a full year of data?"** No. Two days of six contracts are crawled; the rest of the plan is
  measured and extrapolated, and Step 8 awaits a disk decision.
- **"Why only 26 underlyings when the course says 25?"** The live option-watch listed 18; the union with
  the discover day is 26. Kept as-is rather than silently trimmed to match the brief.
- **"How do you know the endpoint contract is right?"** Because saved responses are in `fixtures/` and
  every parser test runs against those bytes. Undocumented fields are marked as such in
  `api-findings.md`.
- **"What about rate limiting or being blocked?"** 125 ms floor (8 req/s measured ceiling, 6 default), market-hours blackout, a circuit
  breaker that trips into `BLOCKED`, and a rule that a block stops the crawl and gets reported instead
  of being routed around with proxies.
- **"Can the web page start a crawl?"** It can queue jobs and ask for `RUNNING`, but it cannot fetch:
  no route handler imports the HTTP client, and a queue written while no worker runs stays unwritten.
  The guard order in `crawler/src/worker.ts` — blocked, desired state, disk, market hours, schedule — is
  checked by the worker alone, so `--ignore-market-hours` has no UI path.
- **"Are the quality numbers good?"** No, and that is expected: coverage is far below 98 % because only
  two days exist. The checks are correct; the crawl is not finished.
- **"What did the AI do?"** See the README disclosure and `00-ai-instructions.md` — but every file above
  is explainable, which is the actual requirement.
