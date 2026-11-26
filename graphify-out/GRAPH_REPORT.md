# Graph Report - tsetmc-options (2026-11-26)

## Corpus Check

- 235 files · ~330,708 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 28 file(s) not represented in the graph (top: .log 8, (none) 5, .gz 5)

## Summary

- 1487 nodes · 4154 edges · 87 communities (77 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 101 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness

- Built from commit: `76decddc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)

- getDaily
- handlers.ts
- time.ts
- crawler
- ApiTryIt.tsx
- info.ts
- docsLibrary.ts
- db.ts
- jsonResponse
- check
- CrawlPanel.tsx
- PageShell
- lib/candles.ts
- app/page.tsx
- sequence.test.ts
- formatNumber
- Demo script and report outline (Step 11)
- compilerOptions
- devDependencies
- Roadmap (Phase 1, solo)
- chain/page.tsx
- crawlStatus.ts
- work.test.ts
- package.json
- dependencies
- Project Overview
- tsetmc-options
- quality.ts
- Local Setup (macOS + Docker)
- PostProgressTracker
- Design System
- Crawler
- ingest.ts
- Development Guidelines
- API findings
- counts
- scripts
- seed.ts
- TSETMC Options Tick Platform — AI / Coding-Agent Instructions
- registry.ts
- eslint.config.mjs
- pipeline.ts
- TSETMC API — Knowledge Status and Discovery Protocol
- Architecture
- migrate
- DailyBar
- dev.ts
- Measurements
- cli.ts
- probe.sh
- AGENTS.md
- queue.ts
- prettier-plugin-tailwindcss@0.6.14
- handlers.test.ts
- PriceChart.tsx
- postcss.config.mjs
- prettier.config.mjs
- yyyymmddToUtcDate
- tsetmc.ts
- next
- src/clean.ts
- getCandles
- SchemaDiagram.tsx
- copy.ts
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
- Tick
- seed
- repairQuality.ts
- crawlProgress.ts
- lastDay.ts
- vitest
- instruments/page.tsx
- worker.ts
- Unified sequence (Excellent level)
- listUnderlyings
- env.ts

## God Nodes (most connected - your core abstractions)

1. `formatNumber()` - 60 edges
2. `vitest` - 44 edges
3. `fa` - 43 edges
4. `yyyymmddToUtcDate()` - 41 edges
5. `@prisma/client` - 37 edges
6. `PageShell()` - 35 edges
7. `prisma` - 31 edges
8. `jsonResponse()` - 28 edges
9. `cleanTicks()` - 24 edges
10. `runWorker()` - 24 edges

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

## Communities (87 total, 10 thin omitted)

### Community 0 - "getDaily"

Cohesion: 0.21
Nodes (10): GET(), GET(), GET(), getDaily(), getDays(), getInstrument(), instrumentExists(), instrumentOr404() (+2 more)

### Community 1 - "handlers.ts"

Cohesion: 0.11
Nodes (28): CANDLE_LIMIT, CandlesInput, candlesQuery, ChainInput, chainQuery, controlBody, ControlInput, coverageQuery (+20 more)

### Community 2 - "time.ts"

Cohesion: 0.10
Nodes (38): at(), day(), jalaliWeekday(), Badge(), Coverage, CoveragePanel(), Day, dayLabel() (+30 more)

### Community 3 - "crawler"

Cohesion: 0.25
Nodes (7): profiles, restart, volumes, services, crawler, volumes, pgdata

### Community 4 - "ApiTryIt.tsx"

Cohesion: 0.05
Nodes (73): nextConfig, projectRoot, CookbookPage(), dynamic, metadata, Method(), Row(), CookbookEndpointPage() (+65 more)

### Community 5 - "info.ts"

Cohesion: 0.27
Nodes (11): asCrawlError(), CrawlError, ErrorKind, FetchFn, attemptTimeoutMs(), buildJobRunner(), ClaimedJob, runnerWithSpy() (+3 more)

### Community 6 - "docsLibrary.ts"

Cohesion: 0.08
Nodes (55): DocsPage(), dynamic, metadata, body(), Contents(), DocPageView(), dynamic, generateMetadata() (+47 more)

### Community 7 - "db.ts"

Cohesion: 0.10
Nodes (13): main(), OUT_DIR, write(), GET(), POST(), GET(), GET(), GET() (+5 more)

### Community 8 - "jsonResponse"

Cohesion: 0.17
Nodes (26): zod, POST(), dynamic, GET(), asJson(), badRequest(), conflict(), forbidden() (+18 more)

### Community 9 - "check"

Cohesion: 0.08
Nodes (25): env, runs-on, services, steps, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER (+17 more)

### Community 10 - "CrawlPanel.tsx"

Cohesion: 0.09
Nodes (32): react, NotFound(), Action, CrawlPanel(), CrawlProgress, CrawlProgressSection(), etaLabel(), faDigits() (+24 more)

### Community 11 - "PageShell"

Cohesion: 0.20
Nodes (22): ChainLoading(), CookbookLoading(), CookbookEndpointLoading(), CrawlLoading(), CrawlPage(), metadata, DocsLoading(), InstrumentLoading() (+14 more)

### Community 12 - "lib/candles.ts"

Cohesion: 0.17
Nodes (16): binnedCte(), bucketFilter(), buildCandles(), CandleRange, CandleSummary, tickFilter(), bucketIsTehranAligned(), CandleRow (+8 more)

### Community 13 - "app/page.tsx"

Cohesion: 0.14
Nodes (26): Components (keep few, reuse), Bar(), change(), dynamic, HomePage(), LastDayPanel(), Line(), percent() (+18 more)

### Community 14 - "sequence.test.ts"

Cohesion: 0.15
Nodes (20): DAY, EXPIRY, GET(), GET(), getStream(), getTicks(), decodeTickCursor(), encodeTickCursor() (+12 more)

### Community 15 - "formatNumber"

Cohesion: 0.17
Nodes (21): As built (Step 7), Language and RTL rules, Daily(), dayLabel(), DayQuality(), Days(), dynamic, Header() (+13 more)

### Community 16 - "Demo script and report outline (Step 11)"

Cohesion: 0.25
Nodes (7): Architecture, as built, Demo script (about 6 minutes), Demo script and report outline (Step 11), Demo setup (do this before the audience arrives), Likely questions and the honest answers, Rehearsal: one line per file, Report outline (6–8 pages)

### Community 17 - "compilerOptions"

Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 18 - "devDependencies"

Cohesion: 0.11
Nodes (18): devDependencies, eslint@^9, lint-staged@16.1.6, prettier@3.6.2, prisma@6.16.2, tailwindcss@^4, @types/react@^19, @types/react-dom@^19 (+10 more)

### Community 19 - "Roadmap (Phase 1, solo)"

Cohesion: 0.11
Nodes (18): Calendar, Follow-ups after Step 10 (12 Nov 2026), Follow-ups after Step 10 (26 Nov 2026), Follow-ups after Step 10 (27 Oct 2026), If you fall behind, Roadmap (Phase 1, solo), Sprint 1 demo checklist (Oct 28), Status (27 Oct 2026) (+10 more)

### Community 20 - "chain/page.tsx"

Cohesion: 0.12
Nodes (20): ChainLine, ChainPage(), dynamic, isClock(), jalali(), Leg(), Search, Answer (+12 more)

### Community 21 - "crawlStatus.ts"

Cohesion: 0.14
Nodes (32): cmdStatus(), allowedKinds(), runWorker(), sleep(), withPostProcessHeartbeat(), WorkerRunOptions, blockedMessage(), decideWorkerState() (+24 more)

### Community 22 - "work.test.ts"

Cohesion: 0.13
Nodes (20): KEY, prepare(), run(), servers, tempDirs, TICKS_BODY, MockResponse, MockServer (+12 more)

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

### Community 27 - "quality.ts"

Cohesion: 0.14
Nodes (24): main(), RejectReason, jalaliYearOf(), decodeQualityNotes(), QualityNotes, sumRejected(), collectQuality(), computeQuality() (+16 more)

### Community 28 - "Local Setup (macOS + Docker)"

Cohesion: 0.17
Nodes (11): Daily development workflow, Disk setup (do this before the big crawl), Docker Compose services, Environment variables (`.env.example`), Local Setup (macOS + Docker), Long crawls on a MacBook, Postgres memory tuning (2026-11-20), Prerequisites (+3 more)

### Community 29 - "PostProgressTracker"

Cohesion: 0.14
Nodes (15): PipelineReport, PostProgressTracker, harness(), isStageProgress(), parsePostProgress(), PostEta, postEtaSec(), PostProgress (+7 more)

### Community 30 - "Design System"

Cohesion: 0.17
Nodes (11): Accessibility floor, Anti-AI checklist (run before finishing any UI work), Charts, Color tokens, Components, Design System, Motion, Spacing, radius, layout (+3 more)

### Community 31 - "Crawler"

Cohesion: 0.13
Nodes (20): candles(), clean(), Circuit breaker (blocked handling), Crawler, Disk and laptop concerns (MacBook), Environment variables used, Job queue behaviour, Logging and progress (+12 more)

### Community 32 - "ingest.ts"

Cohesion: 0.16
Nodes (26): fixtureInfoBody(), ingestWatch(), KNOWN_INFO, loadInfoBody(), loadWatchBody(), processInfo(), dailyCodes(), discoverDays() (+18 more)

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

### Community 39 - "registry.ts"

Cohesion: 0.09
Nodes (43): fixtures, fixtureRegistryReport(), linkInstruments(), upsertUnderlyingSeeds(), upsertWatchUnderlyings(), Classification, classifyInstrument(), OptionKind (+35 more)

### Community 40 - "eslint.config.mjs"

Cohesion: 0.22
Nodes (6): compat, **dirname, eslintConfig, **filename, @eslint/eslintrc@^3, @eslint/eslintrc

### Community 41 - "pipeline.ts"

Cohesion: 0.23
Nodes (13): dayBounds(), CleanSummary, countTickFiles(), contiguousRuns(), dayAfter(), isoDay(), postProcessDays(), postProcessRange() (+5 more)

### Community 42 - "TSETMC API — Knowledge Status and Discovery Protocol"

Cohesion: 0.25
Nodes (7): Discovery protocol (Step 1 in the roadmap), Hypotheses from memory (resolved), Recognising an option among instruments, Request headers and politeness, Status table, Things to confirm explicitly (checklist for `docs/api-findings.md`), TSETMC API — Knowledge Status and Discovery Protocol

### Community 43 - "Architecture"

Cohesion: 0.25
Nodes (7): Architecture, Components and data flow, Configuration (environment variables), Crawl control from the web UI, Disk budget (critical: < 50 GB free), Repo layout (single package, no workspaces), Tech choices

### Community 44 - "migrate"

Cohesion: 0.40
Nodes (5): condition, db, depends_on, environment, migrate

### Community 45 - "DailyBar"

Cohesion: 0.17
Nodes (12): As built (Step 5), Candidate normalizations mentioned in the course (do not invent), Cleaning, Validation, Quality Report, Candles, Parsing, Quality report, Testing, Time conversion, Validation rules (per tick) (+4 more)

### Community 46 - "dev.ts"

Cohesion: 0.12
Nodes (15): As built (Step 6), Backend API, Conventions, Crawl control endpoint, Endpoints, Enqueue endpoint, Implementation notes, Tests (+7 more)

### Community 47 - "Measurements"

Cohesion: 0.20
Nodes (9): Capacity extrapolation for one Jalali year, Clean-clone reproducibility check (2026-10-27), Cleaning and derived data (same day), Frontend (2026-10-27, production build against the crawled database), Live crawl slice (2026-10-27), Measurements, Rate-ceiling experiment (2026-11-12), Seed dataset (2026-10-27) (+1 more)

### Community 48 - "cli.ts"

Cohesion: 0.21
Nodes (33): cmdCandles(), cmdClean(), cmdCrawl(), cmdDaily(), cmdDiscover(), cmdInfo(), cmdIngest(), cmdPlan() (+25 more)

### Community 51 - "queue.ts"

Cohesion: 0.17
Nodes (20): newestRefreshedTradingDay(), postProcessFetchedTicks(), replanTicks(), findUncleanedTickDays(), backoffMs(), eachYyyymmdd(), formatYyyymmdd(), dailyJobKey() (+12 more)

### Community 53 - "handlers.test.ts"

Cohesion: 0.18
Nodes (7): GET(), GET(), getInstruments(), getQualitySummary(), EXPIRY, logDir, instrumentByInsCode()

### Community 54 - "PriceChart.tsx"

Cohesion: 0.22
Nodes (14): ChartSection(), PriceChart, axisTime(), CandleReadout(), CHART_TIMEFRAMES, ChartTimeframe, crosshairTime(), DAILY (+6 more)

### Community 59 - "yyyymmddToUtcDate"

Cohesion: 0.24
Nodes (16): fixtureDailyBody(), KNOWN_DAILY, loadDailyBody(), processDaily(), toInt(), upsertDailyBars(), dailyRelative(), maxDate() (+8 more)

### Community 60 - "tsetmc.ts"

Cohesion: 0.21
Nodes (16): fixtureDiscoverPath(), loadOfflineBody(), processDiscoverDay(), discoverRelative(), upsertUnderlyingsFromDiscover(), enqueueInfoJobs(), closingPriceDailyListUrl(), closingPriceDailyUrl() (+8 more)

### Community 61 - "next"

Cohesion: 0.29
Nodes (7): next, metadata, RootLayout(), vazirmatn, links, navClass(), SiteHeader()

### Community 62 - "src/clean.ts"

Cohesion: 0.17
Nodes (19): cleanTicks(), dailyCounts(), dayRange(), listTickFiles(), reportMissingRaw(), TickFile, copyTicks(), withTransaction() (+11 more)

### Community 63 - "getCandles"

Cohesion: 0.50
Nodes (4): GET(), dayRange(), getCandles(), listCandles()

### Community 64 - "SchemaDiagram.tsx"

Cohesion: 0.17
Nodes (14): DatabaseSchemaPage(), metadata, Anchor, ENUMS, Field, Group, GROUP_COLOR, GROUP_LABELS (+6 more)

### Community 65 - "copy.ts"

Cohesion: 0.50
Nodes (3): field(), TickRow, ticksCopyPayload()

### Community 68 - "environment"

Cohesion: 0.22
Nodes (11): environment, CRAWL_LOG_DIR, CRAWL_SCHEDULE, CRAWL_START_DATE, DATABASE_URL, EXPORT_DIR, MIN_FREE_DISK_GB, RAW_DATA_DIR (+3 more)

### Community 69 - "db"

Cohesion: 0.22
Nodes (9): command, environment, image, ports, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER (+1 more)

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

Cohesion: 0.29
Nodes (7): depends_on, migrate, condition, web, depends_on, ports, volumes

### Community 75 - "healthcheck"

Cohesion: 0.40
Nodes (5): healthcheck, interval, retries, test, timeout

### Community 76 - "Tick"

Cohesion: 0.12
Nodes (18): Database Schema, Notes, Prisma schema (draft), Stack and rules, Charts, Cookbook and documents pages, Crawl page behaviour, Data fetching (+10 more)

### Community 77 - "seed"

Cohesion: 0.50
Nodes (4): command, depends_on, profiles, seed

### Community 78 - "repairQuality.ts"

Cohesion: 0.15
Nodes (16): CliFlags, createFetcher(), delay(), Fetched, Rate limiting (measured), loadTargets(), log(), LOG_PATH (+8 more)

### Community 79 - "crawlProgress.ts"

Cohesion: 0.21
Nodes (14): JobLogLine, buildCrawlProgress(), CrawlDateSpan, CrawlKindProgress, CrawlProgress, DONE_STATUSES, isoDay(), KIND_ORDER (+6 more)

### Community 80 - "lastDay.ts"

Cohesion: 0.33
Nodes (6): DayTotals, isoDay(), lastCrawlDay(), LastDay, LastDayContract, LastDayUnderlying

### Community 81 - "vitest"

Cohesion: 0.12
Nodes (27): TRADES, AHROM, seed(), ZHAROM, buildRawStore(), fixture(), fixturePath(), AHROM (+19 more)

### Community 82 - "instruments/page.tsx"

Cohesion: 0.15
Nodes (15): dynamic, InstrumentsPage(), List(), pageHref(), Search, instrumentsQuery, DailyRow, DayRow (+7 more)

### Community 83 - "worker.ts"

Cohesion: 0.20
Nodes (14): JobRunner, createLoopContext(), logLine(), LoopResult, processOneJob(), WorkerDecision, WorkerState, appendCrawlLog() (+6 more)

### Community 84 - "Unified sequence (Excellent level)"

Cohesion: 0.40
Nodes (5): Chain and stream queries, Last known premium, Underlying price at each option trade (out of scope), Unified sequence (Excellent level), Working definitions (confirm with the TA)

### Community 85 - "listUnderlyings"

Cohesion: 0.50
Nodes (4): GET(), getUnderlyings(), resolveUnderlying(), listUnderlyings()

### Community 86 - "env.ts"

Cohesion: 0.50
Nodes (3): envSchema, loadEnv(), base

## Knowledge Gaps

- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `vitest` to `handlers.ts`, `info.ts`, `db.ts`, `lib/candles.ts`, `sequence.test.ts`, `chain/page.tsx`, `crawlStatus.ts`, `package.json`, `dependencies`, `quality.ts`, `ingest.ts`, `registry.ts`, `pipeline.ts`, `cli.ts`, `queue.ts`, `handlers.test.ts`, `yyyymmddToUtcDate`, `tsetmc.ts`, `src/clean.ts`, `getCrawlCoverage`, `crawlProgress.ts`, `lastDay.ts`, `instruments/page.tsx`, `worker.ts`?**
  _High betweenness centrality (0.075) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `formatNumber()` (e.g. with `As built (Step 7)` and `Language and RTL rules`) actually correct?**
  _`formatNumber()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `handlers.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10804597701149425 - nodes in this community are weakly interconnected._
- **Why does `Tick` connect `Tick` to `CrawlPanel.tsx`, `Architecture`, `DailyBar`, `dev.ts`, `Measurements`, `Demo script and report outline (Step 11)`, `Unified sequence (Excellent level)`, `Project Overview`, `Crawler`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `time.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09988385598141696 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `time.ts`, `ApiTryIt.tsx`, `info.ts`, `docsLibrary.ts`, `jsonResponse`, `lib/candles.ts`, `sequence.test.ts`, `formatNumber`, `devDependencies`, `crawlStatus.ts`, `work.test.ts`, `package.json`, `quality.ts`, `PostProgressTracker`, `ingest.ts`, `registry.ts`, `pipeline.ts`, `queue.ts`, `handlers.test.ts`, `src/clean.ts`, `repairQuality.ts`, `crawlProgress.ts`, `env.ts`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `ApiTryIt.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0533515731874145 - nodes in this community are weakly interconnected._
