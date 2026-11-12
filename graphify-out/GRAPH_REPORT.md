# Graph Report - tsetmc-options (2026-11-13)

## Corpus Check

- 220 files · ~317,125 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: (none) 5, .gz 5, .woff2 3)

## Summary

- 1382 nodes · 3758 edges · 85 communities (74 shown, 11 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 83 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness

- Built from commit: `0e29bac1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)

- work.ts
- handlers.ts
- time.ts
- services
- cookbook.ts
- @prisma/client
- docsLibrary.ts
- handlers.test.ts
- jsonResponse
- check
- CrawlPanel.tsx
- PageShell
- src/clean.ts
- db.ts
- sequence.test.ts
- vitest
- Frontend
- compilerOptions
- devDependencies
- Roadmap (Phase 1, solo)
- chain/page.tsx
- Demo script and report outline (Step 11)
- work.test.ts
- package.json
- dependencies
- Project Overview
- tsetmc-options
- vitest
- Local Setup (macOS + Docker)
- src/clean.test.ts
- Design System
- Crawler
- info.ts
- Development Guidelines
- API findings
- counts
- scripts
- seed.ts
- TSETMC Options Tick Platform — AI / Coding-Agent Instructions
- instruments/page.tsx
- eslint.config.mjs
- [id]/page.tsx
- TSETMC API — Knowledge Status and Discovery Protocol
- Architecture
- migrate
- DailyBar
- dev.ts
- Measurements
- yyyymmddToUtcDate
- probe.sh
- AGENTS.md
- PriceChart.tsx
- prettier-plugin-tailwindcss@0.6.14
- getCandles
- pipeline.ts
- postcss.config.mjs
- prettier.config.mjs
- cmdDiscover
- formatNumber
- next
- parse.ts
- daily.ts
- SchemaDiagram.tsx
- worker.ts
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
- queue.ts
- crawler
- lastDay.ts
- instruments.ts
- pg
- discover.ts
- guards.ts
- env.ts
- getDays

## God Nodes (most connected - your core abstractions)

1. `formatNumber()` - 57 edges
2. `fa` - 42 edges
3. `vitest` - 37 edges
4. `@prisma/client` - 36 edges
5. `yyyymmddToUtcDate()` - 36 edges
6. `PageShell()` - 35 edges
7. `prisma` - 27 edges
8. `jsonResponse()` - 26 edges
9. `runWorker()` - 24 edges
10. `ApiTryIt()` - 23 edges

## Surprising Connections (you probably didn't know these)

- `Loading states: skeletons everywhere` --references--> `Skeleton()` [INFERRED]
  docs/08-frontend.md → src/components/Skeleton.tsx
- `Step 0 — Scaffold (1 day)` --references--> `Skeleton()` [INFERRED]
  docs/11-roadmap.md → src/components/Skeleton.tsx
- `Open question: what "unified sequence" means` --references--> `Tick` [INFERRED]
  docs/01-project-overview.md → src/components/TickTable.tsx
- `Disk budget (critical: < 50 GB free)` --references--> `Tick` [INFERRED]
  docs/03-architecture.md → src/components/TickTable.tsx
- `Parsing` --references--> `Tick` [INFERRED]
  docs/06-cleaning-quality.md → src/components/TickTable.tsx

## Import Cycles

- None detected.

## Communities (85 total, 11 thin omitted)

### Community 0 - "work.ts"

Cohesion: 0.14
Nodes (31): cmdStatus(), allowedKinds(), runWorker(), sleep(), withPostProcessHeartbeat(), WorkerRunOptions, blockedMessage(), decideWorkerState() (+23 more)

### Community 1 - "handlers.ts"

Cohesion: 0.11
Nodes (29): CANDLE_LIMIT, CandlesInput, candlesQuery, ChainInput, chainQuery, controlBody, ControlInput, coverageQuery (+21 more)

### Community 2 - "time.ts"

Cohesion: 0.11
Nodes (33): jalaliWeekday(), Badge(), Coverage, CoveragePanel(), Day, dayLabel(), LEGEND, Month (+25 more)

### Community 3 - "services"

Cohesion: 0.29
Nodes (6): command, profiles, services, seed, volumes, pgdata

### Community 4 - "cookbook.ts"

Cohesion: 0.07
Nodes (57): CookbookPage(), dynamic, metadata, Method(), Row(), CookbookEndpointPage(), dynamic, FieldTable() (+49 more)

### Community 5 - "@prisma/client"

Cohesion: 0.14
Nodes (18): asCrawlError(), CrawlError, ErrorKind, delay(), Fetched, FetchFn, readGzip(), attemptTimeoutMs() (+10 more)

### Community 6 - "docsLibrary.ts"

Cohesion: 0.08
Nodes (55): DocsPage(), dynamic, metadata, body(), Contents(), DocPageView(), dynamic, generateMetadata() (+47 more)

### Community 7 - "handlers.test.ts"

Cohesion: 0.18
Nodes (8): at(), GET(), getQualityInstrument(), at(), EXPIRY, logDir, qualityForInstrument(), tehranLocalToUtc()

### Community 8 - "jsonResponse"

Cohesion: 0.24
Nodes (19): zod, asJson(), badRequest(), conflict(), forbidden(), isSameOrigin(), jsonResponse(), LOOPBACK (+11 more)

### Community 9 - "check"

Cohesion: 0.08
Nodes (25): env, runs-on, services, steps, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER (+17 more)

### Community 10 - "CrawlPanel.tsx"

Cohesion: 0.11
Nodes (18): As built (Step 7), CrawlPage(), metadata, Action, CrawlPanel(), faDigits(), failureColumns, Measure() (+10 more)

### Community 11 - "PageShell"

Cohesion: 0.18
Nodes (23): ChainLoading(), CookbookLoading(), CookbookEndpointLoading(), CrawlLoading(), DocsLoading(), InstrumentLoading(), InstrumentsLoading(), HomeLoading() (+15 more)

### Community 12 - "src/clean.ts"

Cohesion: 0.13
Nodes (22): CleanSummary, cleanTicks(), dailyCounts(), dayRange(), listTickFiles(), reportMissingRaw(), TickFile, copyTicks() (+14 more)

### Community 13 - "db.ts"

Cohesion: 0.11
Nodes (16): main(), OUT_DIR, write(), POST(), GET(), POST(), GET(), GET() (+8 more)

### Community 14 - "sequence.test.ts"

Cohesion: 0.12
Nodes (24): DAY, EXPIRY, GET(), GET(), GET(), notFound(), getChain(), getStream() (+16 more)

### Community 15 - "vitest"

Cohesion: 0.14
Nodes (20): TRADES, AHROM, seed(), ZHAROM, AHROM, fixture(), seedRawFile(), ZHAROM (+12 more)

### Community 16 - "Frontend"

Cohesion: 0.22
Nodes (8): Charts, Data fetching, Definition of done for a page, Frontend, Loading states: skeletons everywhere, Performance (optimized by default), Responsive design (mobile-first), Theme and style

### Community 17 - "compilerOptions"

Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 18 - "devDependencies"

Cohesion: 0.11
Nodes (18): devDependencies, eslint@^9, lint-staged@16.1.6, prettier@3.6.2, prisma@6.16.2, tailwindcss@^4, @types/react@^19, @types/react-dom@^19 (+10 more)

### Community 19 - "Roadmap (Phase 1, solo)"

Cohesion: 0.11
Nodes (18): Calendar, Follow-ups after Step 10 (12 Nov 2026), Follow-ups after Step 10 (27 Oct 2026), If you fall behind, Roadmap (Phase 1, solo), Sprint 1 demo checklist (Oct 28), Status (27 Oct 2026), Step 0 — Scaffold (1 day) (+10 more)

### Community 20 - "chain/page.tsx"

Cohesion: 0.18
Nodes (14): ChainLine, ChainPage(), dynamic, isClock(), jalali(), Leg(), Search, TimeField() (+6 more)

### Community 21 - "Demo script and report outline (Step 11)"

Cohesion: 0.15
Nodes (13): Database Schema, Notes, Prisma schema (draft), Stack and rules, Step 5 — Cleaning and quality (3–4 days, parallel to the crawl), Architecture, as built, Demo script (about 6 minutes), Demo script and report outline (Step 11) (+5 more)

### Community 22 - "work.test.ts"

Cohesion: 0.12
Nodes (22): KEY, prepare(), run(), servers, tempDirs, TICKS_BODY, createFetcher(), MockResponse (+14 more)

### Community 23 - "package.json"

Cohesion: 0.14
Nodes (13): husky@9.1.7, @tailwindcss/postcss@^4, @types/node@^22, @types/pg-copy-streams@^1.2.5, engines, node, name, private (+5 more)

### Community 24 - "dependencies"

Cohesion: 0.14
Nodes (14): dependencies, lightweight-charts@5.0.9, next@15.5.4, pg@8.16.0, pg-copy-streams@6.0.6, @prisma/client@6.16.2, react@19.1.0, react-dom@19.1.0 (+6 more)

### Community 25 - "Project Overview"

Cohesion: 0.15
Nodes (12): Acceptance levels (data coverage), Course project at a glance, Data domain, Deliverables, Glossary (Persian ↔ English), Grading (for context), Key dates (Jalali, with Gregorian), Open question: what "unified sequence" means (+4 more)

### Community 26 - "tsetmc-options"

Cohesion: 0.14
Nodes (13): AI usage disclosure, Crawler, Data directory, Disk, Driving the crawl from the web app, Links, One-command start, Prerequisites (+5 more)

### Community 27 - "vitest"

Cohesion: 0.14
Nodes (22): fixtures, fixtureRegistryReport(), linkInstruments(), upsertUnderlyingSeeds(), upsertUnderlyingsFromDiscover(), vitest, Classification, classifyInstrument() (+14 more)

### Community 28 - "Local Setup (macOS + Docker)"

Cohesion: 0.18
Nodes (10): Daily development workflow, Disk setup (do this before the big crawl), Docker Compose services, Environment variables (`.env.example`), Local Setup (macOS + Docker), Long crawls on a MacBook, Prerequisites, Reproducibility check (Step 9/10) — run 2026-10-27, passed (+2 more)

### Community 29 - "src/clean.test.ts"

Cohesion: 0.14
Nodes (23): emptyRejections(), RejectReason, jalaliToGregorian(), jalaliYearOf(), jalaliYmdToIso(), persianYearFormatter, decodeQualityNotes(), QualityNotes (+15 more)

### Community 30 - "Design System"

Cohesion: 0.17
Nodes (11): Accessibility floor, Anti-AI checklist (run before finishing any UI work), Charts, Color tokens, Components, Design System, Motion, Spacing, radius, layout (+3 more)

### Community 31 - "Crawler"

Cohesion: 0.12
Nodes (18): candles(), clean(), Circuit breaker (blocked handling), Crawler, Disk and laptop concerns (MacBook), Environment variables used, Job queue behaviour, Logging and progress (+10 more)

### Community 32 - "info.ts"

Cohesion: 0.19
Nodes (19): fixtureInfoBody(), ingestWatch(), KNOWN_INFO, loadInfoBody(), loadWatchBody(), processInfo(), infoRelative(), watchRelative() (+11 more)

### Community 33 - "Development Guidelines"

Cohesion: 0.18
Nodes (10): AI usage disclosure (course requirement), CI, Definition of done (mirrors `00-ai-instructions.md`), Development Guidelines, Documentation habits, Environment and secrets, Git conventions, Language and tooling (+2 more)

### Community 34 - "API findings"

Cohesion: 0.18
Nodes (10): 1. Trade history (ticks), 2. Instrument info, 3. Daily history, 4. Instruments on a given day (discovery), 5. Option market watch (active only), 6. Search (optional), API findings, Checklist from `02-tsetmc-api.md` (+2 more)

### Community 35 - "counts"

Cohesion: 0.18
Nodes (10): contracts, counts, candles, dailyBars, instruments, qualityReports, ticks, underlyings (+2 more)

### Community 36 - "scripts"

Cohesion: 0.17
Nodes (12): scripts, build, crawler, dev, dev:web, lint, prepare, seed (+4 more)

### Community 37 - "seed.ts"

Cohesion: 0.22
Nodes (10): CandleRow, DailyBarRow, day(), DIR, InstrumentRow, main(), QualityRow, read() (+2 more)

### Community 38 - "TSETMC Options Tick Platform — AI / Coding-Agent Instructions"

Cohesion: 0.20
Nodes (9): Definition of done for any step, Doc index, Environment facts, First message to give the AI, How to work, Non-negotiable constraints (do not violate without explicit human sign-off), Project in one paragraph, TSETMC Options Tick Platform — AI / Coding-Agent Instructions (+1 more)

### Community 39 - "instruments/page.tsx"

Cohesion: 0.18
Nodes (19): Components (keep few, reuse), react, dynamic, InstrumentsPage(), List(), pageHref(), Search, NotFound() (+11 more)

### Community 40 - "eslint.config.mjs"

Cohesion: 0.22
Nodes (6): compat, **dirname, eslintConfig, **filename, @eslint/eslintrc@^3, @eslint/eslintrc

### Community 41 - "[id]/page.tsx"

Cohesion: 0.23
Nodes (15): next, Daily(), dayLabel(), Days(), dynamic, Header(), InstrumentPage(), Search (+7 more)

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

Cohesion: 0.15
Nodes (12): As built (Step 5), Candidate normalizations mentioned in the course (do not invent), Chain and stream queries, Cleaning, Validation, Quality Report, Candles, Last known premium, Parsing, Testing, Time conversion (+4 more)

### Community 46 - "dev.ts"

Cohesion: 0.09
Nodes (17): As built (Step 6), Backend API, Conventions, Coverage endpoint, Crawl control endpoint, Endpoints, Enqueue endpoint, Implementation notes (+9 more)

### Community 47 - "Measurements"

Cohesion: 0.20
Nodes (9): Capacity extrapolation for one Jalali year, Clean-clone reproducibility check (2026-10-27), Cleaning and derived data (same day), Frontend (2026-10-27, production build against the crawled database), Live crawl slice (2026-10-27), Measurements, Rate-ceiling experiment (2026-11-12), Seed dataset (2026-10-27) (+1 more)

### Community 48 - "yyyymmddToUtcDate"

Cohesion: 0.26
Nodes (16): dayBounds(), postProcessFetchedTicks(), contiguousRuns(), dayAfter(), findUncleanedTickDays(), isoDay(), postProcessDays(), postProcessRange() (+8 more)

### Community 51 - "PriceChart.tsx"

Cohesion: 0.27
Nodes (12): axisTime(), CandleReadout(), CHART_TIMEFRAMES, ChartTimeframe, crosshairTime(), DAILY, PriceChart(), shortJalali (+4 more)

### Community 53 - "getCandles"

Cohesion: 0.18
Nodes (12): GET(), GET(), GET(), dayRange(), getCandles(), getInstrument(), getLastPrice(), instrumentOr404() (+4 more)

### Community 54 - "pipeline.ts"

Cohesion: 0.15
Nodes (19): binnedCte(), bucketFilter(), buildCandles(), CandleRange, CandleSummary, tickFilter(), Quality report, main() (+11 more)

### Community 59 - "cmdDiscover"

Cohesion: 0.19
Nodes (33): cmdCandles(), cmdClean(), cmdCrawl(), cmdDaily(), cmdDiscover(), cmdInfo(), cmdPlan(), cmdQuality() (+25 more)

### Community 60 - "formatNumber"

Cohesion: 0.11
Nodes (29): Language and RTL rules, DayQuality(), Bar(), change(), dynamic, HomePage(), LastDayPanel(), Line() (+21 more)

### Community 61 - "next"

Cohesion: 0.31
Nodes (6): metadata, RootLayout(), vazirmatn, links, navClass(), SiteHeader()

### Community 62 - "parse.ts"

Cohesion: 0.19
Nodes (18): asInsCode(), DailyListResponse, HistoryInDayResponse, InstrumentInfoResponse, nullableNumber(), optionalString(), OptionWatchResponse, parseClosingPriceDailyList() (+10 more)

### Community 63 - "daily.ts"

Cohesion: 0.16
Nodes (20): fixtureDailyBody(), KNOWN_DAILY, loadDailyBody(), processDaily(), toInt(), upsertDailyBars(), dailyRelative(), gzipPath() (+12 more)

### Community 64 - "SchemaDiagram.tsx"

Cohesion: 0.17
Nodes (14): DatabaseSchemaPage(), metadata, Anchor, ENUMS, Field, Group, GROUP_COLOR, GROUP_LABELS (+6 more)

### Community 65 - "worker.ts"

Cohesion: 0.18
Nodes (17): createLoopContext(), logLine(), LoopResult, printProgress(), processOneJob(), runPendingJobs(), WorkerDecision, WorkerState (+9 more)

### Community 68 - "environment"

Cohesion: 0.20
Nodes (12): environment, CRAWL_LOG_DIR, CRAWL_SCHEDULE, CRAWL_START_DATE, DATABASE_URL, EXPORT_DIR, MIN_FREE_DISK_GB, RAW_DATA_DIR (+4 more)

### Community 69 - "db"

Cohesion: 0.25
Nodes (8): environment, image, ports, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, db

### Community 70 - "getCrawlCoverage"

Cohesion: 0.33
Nodes (6): Coverage, CoverageDay, CoverageRequest, CoverageTotals, crawlCoverage(), isoDay()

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

### Community 76 - "queue.ts"

Cohesion: 0.19
Nodes (16): enqueueUnfetchedHistories(), Worker mode, schedule and web control, APPLY, main(), dailyJobKey(), configuredReqPerSec(), countDailyToQueue(), discoverJobKey() (+8 more)

### Community 77 - "crawler"

Cohesion: 0.25
Nodes (8): depends_on, profiles, restart, volumes, migrate, condition, depends_on, crawler

### Community 78 - "lastDay.ts"

Cohesion: 0.20
Nodes (10): Cookbook and documents pages, Crawl page behaviour, Overview page behaviour, Pages, DayTotals, isoDay(), lastCrawlDay(), LastDay (+2 more)

### Community 79 - "instruments.ts"

Cohesion: 0.14
Nodes (14): GET(), getInstruments(), dailyBars(), DailyRow, DayRow, GapListRow, instrumentByInsCode(), InstrumentFilters (+6 more)

### Community 81 - "discover.ts"

Cohesion: 0.57
Nodes (6): fixtureDiscoverPath(), loadOfflineBody(), processDiscoverDay(), discoverRelative(), upsertFromDiscoverRow(), enqueueInfoJobs()

### Community 82 - "guards.ts"

Cohesion: 0.43
Nodes (4): backoffMs(), CircuitState, isTehranMarketHours(), tehranWallClock()

### Community 83 - "env.ts"

Cohesion: 0.50
Nodes (3): envSchema, loadEnv(), base

### Community 84 - "getDays"

Cohesion: 0.67
Nodes (3): GET(), getDays(), daysWithTicks()

## Knowledge Gaps

- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `@prisma/client` to `work.ts`, `handlers.ts`, `handlers.test.ts`, `src/clean.ts`, `db.ts`, `sequence.test.ts`, `vitest`, `chain/page.tsx`, `package.json`, `dependencies`, `vitest`, `src/clean.test.ts`, `info.ts`, `yyyymmddToUtcDate`, `pipeline.ts`, `cmdDiscover`, `daily.ts`, `worker.ts`, `getCrawlCoverage`, `queue.ts`, `lastDay.ts`, `instruments.ts`, `discover.ts`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `formatNumber()` (e.g. with `As built (Step 7)` and `Language and RTL rules`) actually correct?**
  _`formatNumber()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `work.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1422475106685633 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `work.ts`, `time.ts`, `cookbook.ts`, `@prisma/client`, `docsLibrary.ts`, `handlers.test.ts`, `jsonResponse`, `src/clean.ts`, `sequence.test.ts`, `vitest`, `devDependencies`, `work.test.ts`, `package.json`, `src/clean.test.ts`, `yyyymmddToUtcDate`, `pipeline.ts`, `formatNumber`, `parse.ts`, `daily.ts`, `queue.ts`, `guards.ts`, `env.ts`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `handlers.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1053763440860215 - nodes in this community are weakly interconnected._
- **Why does `Tick` connect `Demo script and report outline (Step 11)` to `instruments/page.tsx`, `Architecture`, `DailyBar`, `lastDay.ts`, `Measurements`, `Frontend`, `Project Overview`, `Crawler`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `time.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11411411411411411 - nodes in this community are weakly interconnected._
