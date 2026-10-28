# Graph Report - tsetmc-options (2026-10-29)

## Corpus Check

- 189 files · ~288,440 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: (none) 5, .gz 5, .woff2 3)

## Summary

- 1180 nodes · 3144 edges · 77 communities (67 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 69 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness

- Built from commit: `5da5c43c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)

- work.ts
- handlers.ts
- time.ts
- services
- queue.ts
- crawl.test.ts
- quality/page.tsx
- runJob.ts
- jsonResponse
- check
- CrawlPanel.tsx
- PageShell
- lib/candles.ts
- db.ts
- sequence.test.ts
- vitest
- Tick
- compilerOptions
- devDependencies
- Roadmap (Phase 1, solo)
- next
- registry.ts
- time.ts
- package.json
- dependencies
- Project Overview
- tsetmc-options
- notFound
- Local Setup (macOS + Docker)
- cli.ts
- Design System
- Crawler
- cmdDiscover
- Development Guidelines
- API findings
- counts
- scripts
- seed.ts
- TSETMC Options Tick Platform — AI / Coding-Agent Instructions
- Frontend
- eslint.config.mjs
- [id]/page.tsx
- TSETMC API — Knowledge Status and Discovery Protocol
- Architecture
- migrate
- DailyBar
- dev.ts
- Measurements
- Demo script and report outline (Step 11)
- probe.sh
- AGENTS.md
- worker.ts
- prettier-plugin-tailwindcss@0.6.14
- src/clean.test.ts
- getChain
- postcss.config.mjs
- prettier.config.mjs
- PriceChart.tsx
- parse.ts
- info.ts
- instruments/page.tsx
- daily.ts
- getCandles
- tsetmc.ts
- eslint-config-next@15.5.4
- tsx@4.20.5
- environment
- db
- getCrawlCoverage
- lint-staged
- context
- web
- @types/pg@^8.11.14
- healthcheck
- crawler

## God Nodes (most connected - your core abstractions)

1. `formatNumber()` - 39 edges
2. `yyyymmddToUtcDate()` - 36 edges
3. `@prisma/client` - 31 edges
4. `vitest` - 30 edges
5. `prisma` - 27 edges
6. `jsonResponse()` - 26 edges
7. `fa` - 26 edges
8. `runWorker()` - 24 edges
9. `PageShell()` - 23 edges
10. `formatYyyymmdd()` - 22 edges

## Surprising Connections (you probably didn't know these)

- `Loading states: skeletons everywhere` --references--> `Skeleton()` [INFERRED]
  docs/08-frontend.md → src/components/Skeleton.tsx
- `Step 0 — Scaffold (1 day)` --references--> `Skeleton()` [INFERRED]
  docs/11-roadmap.md → src/components/Skeleton.tsx
- `Disk budget (critical: < 50 GB free)` --references--> `Tick` [INFERRED]
  docs/03-architecture.md → src/components/TickTable.tsx
- `Parsing` --references--> `Tick` [INFERRED]
  docs/06-cleaning-quality.md → src/components/TickTable.tsx
- `Performance (optimized by default)` --references--> `Tick` [INFERRED]
  docs/08-frontend.md → src/components/TickTable.tsx

## Import Cycles

- None detected.

## Communities (77 total, 10 thin omitted)

### Community 0 - "work.ts"

Cohesion: 0.14
Nodes (32): cmdStatus(), allowedKinds(), runWorker(), sleep(), withPostProcessHeartbeat(), WorkerRunOptions, blockedMessage(), decideWorkerState() (+24 more)

### Community 1 - "handlers.ts"

Cohesion: 0.11
Nodes (27): CANDLE_LIMIT, CandlesInput, candlesQuery, ChainInput, chainQuery, controlBody, ControlInput, coverageQuery (+19 more)

### Community 2 - "time.ts"

Cohesion: 0.11
Nodes (36): at(), day(), Badge(), Coverage, CoveragePanel(), Day, dayLabel(), LEGEND (+28 more)

### Community 3 - "services"

Cohesion: 0.29
Nodes (6): command, profiles, services, seed, volumes, pgdata

### Community 4 - "queue.ts"

Cohesion: 0.17
Nodes (24): eachYyyymmdd(), formatYyyymmdd(), isTseSessionDay(), yyyymmddToUtcDate(), barDate(), crawlEta(), dailyJobKey(), formatBarDay() (+16 more)

### Community 5 - "crawl.test.ts"

Cohesion: 0.13
Nodes (17): KEY, prepare(), run(), servers, tempDirs, TICKS_BODY, MockResponse, MockServer (+9 more)

### Community 6 - "quality/page.tsx"

Cohesion: 0.21
Nodes (15): Components (keep few, reuse), Language and RTL rules, DayQuality(), Bar(), dynamic, HomePage(), percent(), QualitySections() (+7 more)

### Community 7 - "runJob.ts"

Cohesion: 0.16
Nodes (17): asCrawlError(), CrawlError, ErrorKind, delay(), Fetched, FetchFn, rawExists(), ticksRelative() (+9 more)

### Community 8 - "jsonResponse"

Cohesion: 0.19
Nodes (18): zod, POST(), GET(), asJson(), badRequest(), conflict(), forbidden(), isSameOrigin() (+10 more)

### Community 9 - "check"

Cohesion: 0.08
Nodes (25): env, runs-on, services, steps, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER (+17 more)

### Community 10 - "CrawlPanel.tsx"

Cohesion: 0.10
Nodes (26): As built (Step 7), react, Action, CrawlPanel(), faDigits(), failureColumns, Measure(), queueColumns (+18 more)

### Community 11 - "PageShell"

Cohesion: 0.24
Nodes (19): ChainLoading(), CrawlLoading(), CrawlPage(), metadata, InstrumentLoading(), InstrumentsLoading(), HomeLoading(), QualityLoading() (+11 more)

### Community 12 - "lib/candles.ts"

Cohesion: 0.12
Nodes (26): binnedCte(), bucketFilter(), buildCandles(), CandleRange, CandleSummary, dayBounds(), tickFilter(), CleanSummary (+18 more)

### Community 13 - "db.ts"

Cohesion: 0.13
Nodes (16): main(), OUT_DIR, write(), POST(), GET(), GET(), GET(), GET() (+8 more)

### Community 14 - "sequence.test.ts"

Cohesion: 0.15
Nodes (19): DAY, EXPIRY, @prisma/client, GET(), GET(), getStream(), getTicks(), listCandles() (+11 more)

### Community 15 - "vitest"

Cohesion: 0.21
Nodes (13): fixtureDiscoverPath(), loadOfflineBody(), processDiscoverDay(), fixtures, discoverRelative(), gzipPath(), StoredRaw, writeGzipAtomic() (+5 more)

### Community 16 - "Tick"

Cohesion: 0.12
Nodes (20): candles(), clean(), Acceptance levels (data coverage), Open question: what "unified sequence" means, Database Schema, Notes, Prisma schema (draft), Stack and rules (+12 more)

### Community 17 - "compilerOptions"

Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 18 - "devDependencies"

Cohesion: 0.11
Nodes (18): devDependencies, eslint@^9, lint-staged@16.1.6, prettier@3.6.2, prisma@6.16.2, tailwindcss@^4, @types/react@^19, @types/react-dom@^19 (+10 more)

### Community 19 - "Roadmap (Phase 1, solo)"

Cohesion: 0.12
Nodes (16): Calendar, Follow-ups after Step 10 (27 Oct 2026), If you fall behind, Roadmap (Phase 1, solo), Sprint 1 demo checklist (Oct 28), Status (27 Oct 2026), Step 0 — Scaffold (1 day), Step 10 — Docker finish (1–2 days) (+8 more)

### Community 20 - "next"

Cohesion: 0.23
Nodes (8): next, metadata, RootLayout(), vazirmatn, DayOption, links, navClass(), SiteHeader()

### Community 21 - "registry.ts"

Cohesion: 0.21
Nodes (14): Classification, classifyInstrument(), OptionKind, parseOptionName(), fixtures, jalaliToGregorian(), jalaliYmdToIso(), persianYearFormatter (+6 more)

### Community 22 - "time.ts"

Cohesion: 0.13
Nodes (18): ChainLine, ChainPage(), dynamic, isClock(), jalali(), Leg(), Search, HOURS (+10 more)

### Community 23 - "package.json"

Cohesion: 0.14
Nodes (13): husky@9.1.7, @tailwindcss/postcss@^4, @types/node@^22, @types/pg-copy-streams@^1.2.5, engines, node, name, private (+5 more)

### Community 24 - "dependencies"

Cohesion: 0.14
Nodes (14): dependencies, lightweight-charts@5.0.9, next@15.5.4, pg@8.16.0, pg-copy-streams@6.0.6, @prisma/client@6.16.2, react@19.1.0, react-dom@19.1.0 (+6 more)

### Community 25 - "Project Overview"

Cohesion: 0.18
Nodes (10): Course project at a glance, Data domain, Deliverables, Glossary (Persian ↔ English), Grading (for context), Key dates (Jalali, with Gregorian), Phase 1 pipeline, Project Overview (+2 more)

### Community 26 - "tsetmc-options"

Cohesion: 0.14
Nodes (13): AI usage disclosure, Crawler, Data directory, Disk, Driving the crawl from the web app, Links, One-command start, Prerequisites (+5 more)

### Community 27 - "notFound"

Cohesion: 0.14
Nodes (16): GET(), GET(), GET(), GET(), GET(), notFound(), getDaily(), getDays() (+8 more)

### Community 28 - "Local Setup (macOS + Docker)"

Cohesion: 0.17
Nodes (12): seed(), Daily development workflow, Disk setup (do this before the big crawl), Docker Compose services, Environment variables (`.env.example`), Local Setup (macOS + Docker), Long crawls on a MacBook, Prerequisites (+4 more)

### Community 29 - "cli.ts"

Cohesion: 0.17
Nodes (27): cmdCandles(), cmdClean(), cmdCrawl(), cmdPlan(), cmdQuality(), cmdWork(), enqueueUnfetchedHistories(), FinishedDays (+19 more)

### Community 30 - "Design System"

Cohesion: 0.17
Nodes (11): Accessibility floor, Anti-AI checklist (run before finishing any UI work), Charts, Color tokens, Components, Design System, Motion, Spacing, radius, layout (+3 more)

### Community 31 - "Crawler"

Cohesion: 0.15
Nodes (12): Circuit breaker (blocked handling), Crawler, Disk and laptop concerns (MacBook), Environment variables used, Job queue behaviour, Logging and progress, Market-hours guard, Rate limiting and backoff (+4 more)

### Community 32 - "cmdDiscover"

Cohesion: 0.27
Nodes (16): cmdDaily(), cmdDiscover(), cmdInfo(), createFetcher(), registryCounts(), backoffMs(), assertDisk(), classifyHttpBody() (+8 more)

### Community 33 - "Development Guidelines"

Cohesion: 0.18
Nodes (10): AI usage disclosure (course requirement), CI, Definition of done (mirrors `00-ai-instructions.md`), Development Guidelines, Documentation habits, Environment and secrets, Git conventions, Language and tooling (+2 more)

### Community 34 - "API findings"

Cohesion: 0.20
Nodes (9): 1. Trade history (ticks), 2. Instrument info, 4. Instruments on a given day (discovery), 5. Option market watch (active only), 6. Search (optional), API findings, Checklist from `02-tsetmc-api.md`, Discovery plan for Step 2 (implemented) (+1 more)

### Community 35 - "counts"

Cohesion: 0.18
Nodes (10): contracts, counts, candles, dailyBars, instruments, qualityReports, ticks, underlyings (+2 more)

### Community 36 - "scripts"

Cohesion: 0.17
Nodes (12): scripts, build, crawler, dev, dev:web, lint, prepare, seed (+4 more)

### Community 37 - "seed.ts"

Cohesion: 0.22
Nodes (9): CandleRow, DailyBarRow, DIR, InstrumentRow, main(), QualityRow, read(), TickRow (+1 more)

### Community 38 - "TSETMC Options Tick Platform — AI / Coding-Agent Instructions"

Cohesion: 0.20
Nodes (9): Definition of done for any step, Doc index, Environment facts, First message to give the AI, How to work, Non-negotiable constraints (do not violate without explicit human sign-off), Project in one paragraph, TSETMC Options Tick Platform — AI / Coding-Agent Instructions (+1 more)

### Community 39 - "Frontend"

Cohesion: 0.18
Nodes (10): Charts, Crawl page behaviour, Data fetching, Definition of done for a page, Frontend, Loading states: skeletons everywhere, Pages, Performance (optimized by default) (+2 more)

### Community 40 - "eslint.config.mjs"

Cohesion: 0.22
Nodes (6): compat, **dirname, eslintConfig, **filename, @eslint/eslintrc@^3, @eslint/eslintrc

### Community 41 - "[id]/page.tsx"

Cohesion: 0.11
Nodes (31): Daily(), dayLabel(), Days(), dynamic, Header(), InstrumentPage(), Search, BAR_TONE (+23 more)

### Community 42 - "TSETMC API — Knowledge Status and Discovery Protocol"

Cohesion: 0.25
Nodes (7): Discovery protocol (Step 1 in the roadmap), Hypotheses from memory (resolved), Recognising an option among instruments, Request headers and politeness, Status table, Things to confirm explicitly (checklist for `docs/api-findings.md`), TSETMC API — Knowledge Status and Discovery Protocol

### Community 43 - "Architecture"

Cohesion: 0.25
Nodes (7): Architecture, Components and data flow, Configuration (environment variables), Crawl control from the web UI, Disk budget (critical: < 50 GB free), Repo layout (single package, no workspaces), Tech choices

### Community 44 - "migrate"

Cohesion: 0.50
Nodes (4): condition, db, depends_on, migrate

### Community 45 - "DailyBar"

Cohesion: 0.18
Nodes (11): As built (Step 5), Candidate normalizations mentioned in the course (do not invent), Cleaning, Validation, Quality Report, Candles, Parsing, Quality report, Testing, Time conversion, Validation rules (per tick) (+3 more)

### Community 46 - "dev.ts"

Cohesion: 0.09
Nodes (17): As built (Step 6), Backend API, Conventions, Coverage endpoint, Crawl control endpoint, Endpoints, Enqueue endpoint, Implementation notes (+9 more)

### Community 47 - "Measurements"

Cohesion: 0.22
Nodes (8): Capacity extrapolation for one Jalali year, Clean-clone reproducibility check (2026-10-27), Cleaning and derived data (same day), Frontend (2026-10-27, production build against the crawled database), Live crawl slice (2026-10-27), Measurements, Seed dataset (2026-10-27), Ten-day backfill for every listed contract (2026-10-28)

### Community 48 - "Demo script and report outline (Step 11)"

Cohesion: 0.29
Nodes (6): Architecture, as built, Demo script (about 6 minutes), Demo script and report outline (Step 11), Demo setup (do this before the audience arrives), Likely questions and the honest answers, Report outline (6–8 pages)

### Community 51 - "worker.ts"

Cohesion: 0.19
Nodes (16): logLine(), LoopResult, printProgress(), processOneJob(), runPendingJobs(), WorkerDecision, WorkerState, appendCrawlLog() (+8 more)

### Community 53 - "src/clean.test.ts"

Cohesion: 0.06
Nodes (59): TRADES, cleanTicks(), dailyCounts(), dayRange(), listTickFiles(), reportMissingRaw(), AHROM, ZHAROM (+51 more)

### Community 54 - "getChain"

Cohesion: 0.40
Nodes (5): GET(), getChain(), resolveUnderlying(), listUnderlyings(), optionChain()

### Community 59 - "PriceChart.tsx"

Cohesion: 0.23
Nodes (13): ChartSection(), PriceChart, axisTime(), CandleReadout(), CHART_TIMEFRAMES, ChartTimeframe, crosshairTime(), DAILY (+5 more)

### Community 60 - "parse.ts"

Cohesion: 0.14
Nodes (23): fixtureRegistryReport(), asInsCode(), DailyListResponse, HistoryInDayResponse, InstrumentInfoResponse, nullableNumber(), optionalString(), OptionWatchResponse (+15 more)

### Community 61 - "info.ts"

Cohesion: 0.29
Nodes (12): fixtureInfoBody(), ingestWatch(), KNOWN_INFO, loadInfoBody(), loadWatchBody(), processInfo(), infoRelative(), readGzip() (+4 more)

### Community 62 - "instruments/page.tsx"

Cohesion: 0.36
Nodes (7): dynamic, InstrumentsPage(), List(), pageHref(), Search, instrumentsQuery, listInstruments()

### Community 63 - "daily.ts"

Cohesion: 0.33
Nodes (11): fixtureDailyBody(), KNOWN_DAILY, loadDailyBody(), processDaily(), toInt(), upsertDailyBars(), dailyRelative(), maxDate() (+3 more)

### Community 64 - "getCandles"

Cohesion: 0.67
Nodes (3): GET(), dayRange(), getCandles()

### Community 65 - "tsetmc.ts"

Cohesion: 0.36
Nodes (9): closingPriceDailyListUrl(), closingPriceDailyUrl(), instrumentInfoUrl(), instrumentSearchUrl(), instrumentsHistoryInDayUrl(), optionMarketWatchUrl(), tradeHistoryUrl(), TSETMC_CDN (+1 more)

### Community 68 - "environment"

Cohesion: 0.20
Nodes (12): environment, CRAWL_LOG_DIR, CRAWL_SCHEDULE, CRAWL_START_DATE, DATABASE_URL, EXPORT_DIR, MIN_FREE_DISK_GB, RAW_DATA_DIR (+4 more)

### Community 69 - "db"

Cohesion: 0.25
Nodes (8): environment, image, ports, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, db

### Community 70 - "getCrawlCoverage"

Cohesion: 0.24
Nodes (8): GET(), getCrawlCoverage(), Coverage, CoverageDay, CoverageRequest, CoverageTotals, crawlCoverage(), isoDay()

### Community 71 - "lint-staged"

Cohesion: 0.67
Nodes (3): lint-staged, _.{json,md,css}, _.{ts,tsx}

### Community 72 - "context"

Cohesion: 0.48
Nodes (7): context, dockerfile, target, build, build, build, build

### Community 73 - "web"

Cohesion: 0.50
Nodes (4): web, depends_on, ports, volumes

### Community 75 - "healthcheck"

Cohesion: 0.40
Nodes (5): healthcheck, interval, retries, test, timeout

### Community 77 - "crawler"

Cohesion: 0.25
Nodes (8): depends_on, profiles, restart, volumes, migrate, condition, depends_on, crawler

## Knowledge Gaps

- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `sequence.test.ts` to `work.ts`, `handlers.ts`, `queue.ts`, `runJob.ts`, `lib/candles.ts`, `db.ts`, `vitest`, `registry.ts`, `time.ts`, `package.json`, `dependencies`, `notFound`, `cli.ts`, `[id]/page.tsx`, `worker.ts`, `src/clean.test.ts`, `info.ts`, `daily.ts`, `getCrawlCoverage`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Should `work.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13765182186234817 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `work.ts`, `cmdDiscover`, `time.ts`, `queue.ts`, `crawl.test.ts`, `jsonResponse`, `lib/candles.ts`, `sequence.test.ts`, `devDependencies`, `src/clean.test.ts`, `registry.ts`, `package.json`, `notFound`, `parse.ts`, `cli.ts`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Should `handlers.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11330049261083744 - nodes in this community are weakly interconnected._
- **Why does `Tick` connect `Tick` to `Frontend`, `CrawlPanel.tsx`, `Architecture`, `DailyBar`, `Measurements`, `Demo script and report outline (Step 11)`, `Local Setup (macOS + Docker)`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `time.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10512820512820513 - nodes in this community are weakly interconnected._
- **Should `crawl.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13438735177865613 - nodes in this community are weakly interconnected._
