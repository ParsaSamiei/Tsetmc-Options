# Graph Report - tsetmc-options (2026-11-12)

## Corpus Check

- 210 files · ~311,818 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: (none) 5, .gz 5, .woff2 3)

## Summary

- 1347 nodes · 3679 edges · 77 communities (67 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 81 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness

- Built from commit: `7267b4d8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)

- cli.ts
- handlers.ts
- time.ts
- services
- cookbook.ts
- crawl.test.ts
- docsLibrary.ts
- @prisma/client
- jsonResponse
- check
- CrawlPanel.tsx
- PageShell
- instruments.ts
- db.ts
- sequence.test.ts
- vitest
- Tick
- compilerOptions
- devDependencies
- Roadmap (Phase 1, solo)
- app/page.tsx
- parse.ts
- ApiTryIt.tsx
- package.json
- dependencies
- Project Overview
- tsetmc-options
- handlers.test.ts
- Local Setup (macOS + Docker)
- docs/[slug]/page.tsx
- Design System
- Crawler
- info.ts
- Development Guidelines
- API findings
- counts
- scripts
- seed.ts
- TSETMC Options Tick Platform — AI / Coding-Agent Instructions
- Frontend
- eslint.config.mjs
- formatNumber
- TSETMC API — Knowledge Status and Discovery Protocol
- Architecture
- migrate
- DailyBar
- dev.ts
- Measurements
- Demo script and report outline (Step 11)
- probe.sh
- AGENTS.md
- PriceChart.tsx
- prettier-plugin-tailwindcss@0.6.14
- getCandles
- pipeline.ts
- postcss.config.mjs
- prettier.config.mjs
- classify.test.ts
- tsetmc.ts
- next
- lastDay.ts
- daily.ts
- getDays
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
- src/clean.ts
- crawler

## God Nodes (most connected - your core abstractions)

1. `formatNumber()` - 57 edges
2. `fa` - 40 edges
3. `yyyymmddToUtcDate()` - 36 edges
4. `vitest` - 35 edges
5. `@prisma/client` - 33 edges
6. `PageShell()` - 33 edges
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

## Communities (77 total, 10 thin omitted)

### Community 0 - "cli.ts"

Cohesion: 0.05
Nodes (111): dayBounds(), cmdCandles(), cmdClean(), cmdCrawl(), cmdDaily(), cmdDiscover(), cmdInfo(), cmdPlan() (+103 more)

### Community 1 - "handlers.ts"

Cohesion: 0.11
Nodes (29): CANDLE_LIMIT, CandlesInput, candlesQuery, ChainInput, chainQuery, controlBody, ControlInput, coverageQuery (+21 more)

### Community 2 - "time.ts"

Cohesion: 0.10
Nodes (38): day(), dynamic, InstrumentsPage(), List(), pageHref(), Search, Badge(), Coverage (+30 more)

### Community 3 - "services"

Cohesion: 0.29
Nodes (6): command, profiles, services, seed, volumes, pgdata

### Community 4 - "cookbook.ts"

Cohesion: 0.07
Nodes (50): Cookbook and documents pages, Crawl page behaviour, Pages, CookbookPage(), dynamic, metadata, Method(), Row() (+42 more)

### Community 5 - "crawl.test.ts"

Cohesion: 0.11
Nodes (24): KEY, prepare(), servers, tempDirs, TICKS_BODY, createFetcher(), delay(), Fetched (+16 more)

### Community 6 - "docsLibrary.ts"

Cohesion: 0.09
Nodes (45): generateMetadata(), BlockView(), Heading(), HEADING_CLASS, ListItemView(), MarkdownView(), TableView(), DocLinks (+37 more)

### Community 7 - "@prisma/client"

Cohesion: 0.19
Nodes (15): processDiscoverDay(), asCrawlError(), CrawlError, ErrorKind, readGzip(), buildJobRunner(), ClaimedJob, JobRunner (+7 more)

### Community 8 - "jsonResponse"

Cohesion: 0.24
Nodes (19): zod, asJson(), badRequest(), conflict(), forbidden(), isSameOrigin(), jsonResponse(), LOOPBACK (+11 more)

### Community 9 - "check"

Cohesion: 0.08
Nodes (25): env, runs-on, services, steps, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER (+17 more)

### Community 10 - "CrawlPanel.tsx"

Cohesion: 0.12
Nodes (16): As built (Step 7), Action, CrawlPanel(), faDigits(), failureColumns, Measure(), queueColumns, Status (+8 more)

### Community 11 - "PageShell"

Cohesion: 0.20
Nodes (22): ChainLoading(), CookbookLoading(), CookbookEndpointLoading(), CrawlLoading(), CrawlPage(), metadata, DocsLoading(), InstrumentLoading() (+14 more)

### Community 12 - "instruments.ts"

Cohesion: 0.14
Nodes (14): GET(), getInstruments(), dailyBars(), DailyRow, DayRow, GapListRow, instrumentByInsCode(), InstrumentFilters (+6 more)

### Community 13 - "db.ts"

Cohesion: 0.11
Nodes (16): main(), OUT_DIR, write(), POST(), GET(), POST(), GET(), GET() (+8 more)

### Community 14 - "sequence.test.ts"

Cohesion: 0.12
Nodes (24): DAY, EXPIRY, GET(), GET(), GET(), notFound(), getChain(), getStream() (+16 more)

### Community 15 - "vitest"

Cohesion: 0.12
Nodes (24): TRADES, AHROM, seed(), ZHAROM, AHROM, fixture(), seedRawFile(), ZHAROM (+16 more)

### Community 16 - "Tick"

Cohesion: 0.16
Nodes (13): Database Schema, Notes, Prisma schema (draft), Stack and rules, Candles, Chain and stream queries, Last known premium, Underlying price at each option trade (out of scope) (+5 more)

### Community 17 - "compilerOptions"

Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 18 - "devDependencies"

Cohesion: 0.11
Nodes (18): devDependencies, eslint@^9, lint-staged@16.1.6, prettier@3.6.2, prisma@6.16.2, tailwindcss@^4, @types/react@^19, @types/react-dom@^19 (+10 more)

### Community 19 - "Roadmap (Phase 1, solo)"

Cohesion: 0.11
Nodes (17): Calendar, Follow-ups after Step 10 (12 Nov 2026), Follow-ups after Step 10 (27 Oct 2026), If you fall behind, Roadmap (Phase 1, solo), Sprint 1 demo checklist (Oct 28), Status (27 Oct 2026), Step 0 — Scaffold (1 day) (+9 more)

### Community 20 - "app/page.tsx"

Cohesion: 0.11
Nodes (31): ChainLine, ChainPage(), dynamic, isClock(), jalali(), Leg(), Search, Bar() (+23 more)

### Community 21 - "parse.ts"

Cohesion: 0.13
Nodes (30): fixtureRegistryReport(), upsertUnderlyingSeeds(), upsertUnderlyingsFromDiscover(), upsertWatchUnderlyings(), asInsCode(), DailyListResponse, HistoryInDayResponse, InstrumentInfoResponse (+22 more)

### Community 22 - "ApiTryIt.tsx"

Cohesion: 0.16
Nodes (17): react, Answer, BodyField(), Hint(), InstrumentHit, Label(), Labeled, ParamField() (+9 more)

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

### Community 27 - "handlers.test.ts"

Cohesion: 0.18
Nodes (8): at(), GET(), getQualityInstrument(), at(), EXPIRY, logDir, qualityForInstrument(), tehranLocalToUtc()

### Community 28 - "Local Setup (macOS + Docker)"

Cohesion: 0.18
Nodes (10): Daily development workflow, Disk setup (do this before the big crawl), Docker Compose services, Environment variables (`.env.example`), Local Setup (macOS + Docker), Long crawls on a MacBook, Prerequisites, Reproducibility check (Step 9/10) — run 2026-10-27, passed (+2 more)

### Community 29 - "docs/[slug]/page.tsx"

Cohesion: 0.22
Nodes (14): DocsPage(), dynamic, metadata, body(), Contents(), DocPageView(), dynamic, neighbours() (+6 more)

### Community 30 - "Design System"

Cohesion: 0.17
Nodes (11): Accessibility floor, Anti-AI checklist (run before finishing any UI work), Charts, Color tokens, Components, Design System, Motion, Spacing, radius, layout (+3 more)

### Community 31 - "Crawler"

Cohesion: 0.12
Nodes (17): candles(), clean(), Circuit breaker (blocked handling), Crawler, Disk and laptop concerns (MacBook), Environment variables used, Job queue behaviour, Logging and progress (+9 more)

### Community 32 - "info.ts"

Cohesion: 0.19
Nodes (15): fixtureDiscoverPath(), loadOfflineBody(), fixtures, fixtureInfoBody(), KNOWN_INFO, loadInfoBody(), loadWatchBody(), processInfo() (+7 more)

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

Cohesion: 0.22
Nodes (8): Charts, Data fetching, Definition of done for a page, Frontend, Loading states: skeletons everywhere, Performance (optimized by default), Responsive design (mobile-first), Theme and style

### Community 40 - "eslint.config.mjs"

Cohesion: 0.22
Nodes (6): compat, **dirname, eslintConfig, **filename, @eslint/eslintrc@^3, @eslint/eslintrc

### Community 41 - "formatNumber"

Cohesion: 0.12
Nodes (29): Language and RTL rules, Daily(), dayLabel(), DayQuality(), Days(), dynamic, Header(), InstrumentPage() (+21 more)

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

Cohesion: 0.20
Nodes (9): Capacity extrapolation for one Jalali year, Clean-clone reproducibility check (2026-10-27), Cleaning and derived data (same day), Frontend (2026-10-27, production build against the crawled database), Live crawl slice (2026-10-27), Measurements, Rate-ceiling experiment (2026-11-12), Seed dataset (2026-10-27) (+1 more)

### Community 48 - "Demo script and report outline (Step 11)"

Cohesion: 0.25
Nodes (7): Architecture, as built, Demo script (about 6 minutes), Demo script and report outline (Step 11), Demo setup (do this before the audience arrives), Likely questions and the honest answers, Rehearsal: one line per file, Report outline (6–8 pages)

### Community 51 - "PriceChart.tsx"

Cohesion: 0.21
Nodes (15): Components (keep few, reuse), ChartSection(), PriceChart, axisTime(), CandleReadout(), CHART_TIMEFRAMES, ChartTimeframe, crosshairTime() (+7 more)

### Community 53 - "getCandles"

Cohesion: 0.18
Nodes (12): GET(), GET(), GET(), dayRange(), getCandles(), getInstrument(), getLastPrice(), instrumentOr404() (+4 more)

### Community 54 - "pipeline.ts"

Cohesion: 0.12
Nodes (25): binnedCte(), bucketFilter(), buildCandles(), CandleRange, CandleSummary, tickFilter(), CleanSummary, contiguousRuns() (+17 more)

### Community 59 - "classify.test.ts"

Cohesion: 0.29
Nodes (8): Classification, classifyInstrument(), OptionKind, parseOptionName(), fixtures, jalaliToGregorian(), jalaliYmdToIso(), persianYearFormatter

### Community 60 - "tsetmc.ts"

Cohesion: 0.19
Nodes (12): fixtures, ticksAscending(), closingPriceDailyListUrl(), closingPriceDailyUrl(), instrumentInfoUrl(), instrumentSearchUrl(), instrumentsHistoryInDayUrl(), optionMarketWatchUrl() (+4 more)

### Community 61 - "next"

Cohesion: 0.29
Nodes (7): next, metadata, RootLayout(), vazirmatn, links, navClass(), SiteHeader()

### Community 62 - "lastDay.ts"

Cohesion: 0.29
Nodes (7): Overview page behaviour, DayTotals, isoDay(), lastCrawlDay(), LastDay, LastDayContract, LastDayUnderlying

### Community 63 - "daily.ts"

Cohesion: 0.22
Nodes (15): fixtureDailyBody(), KNOWN_DAILY, loadDailyBody(), processDaily(), toInt(), upsertDailyBars(), dailyRelative(), writeGzipAtomic() (+7 more)

### Community 64 - "getDays"

Cohesion: 0.67
Nodes (3): GET(), getDays(), daysWithTicks()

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

### Community 76 - "src/clean.ts"

Cohesion: 0.08
Nodes (42): cleanTicks(), dailyCounts(), dayRange(), listTickFiles(), reportMissingRaw(), TickFile, copyTicks(), field() (+34 more)

### Community 77 - "crawler"

Cohesion: 0.25
Nodes (8): depends_on, profiles, restart, volumes, migrate, condition, depends_on, crawler

## Knowledge Gaps

- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `Tick` connect `Tick` to `Frontend`, `Architecture`, `DailyBar`, `Measurements`, `Demo script and report outline (Step 11)`, `app/page.tsx`, `Project Overview`, `lastDay.ts`, `Crawler`?**
  _High betweenness centrality (0.075) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `formatNumber()` (e.g. with `As built (Step 7)` and `Language and RTL rules`) actually correct?**
  _`formatNumber()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `cli.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.054859868813357186 - nodes in this community are weakly interconnected._
- **Why does `@prisma/client` connect `vitest` to `cli.ts`, `info.ts`, `handlers.ts`, `getCrawlCoverage`, `@prisma/client`, `src/clean.ts`, `db.ts`, `sequence.test.ts`, `instruments.ts`, `app/page.tsx`, `parse.ts`, `pipeline.ts`, `package.json`, `dependencies`, `handlers.test.ts`, `lastDay.ts`, `daily.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Should `handlers.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1053763440860215 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `info.ts`, `cli.ts`, `time.ts`, `cookbook.ts`, `crawl.test.ts`, `docsLibrary.ts`, `jsonResponse`, `handlers.test.ts`, `formatNumber`, `src/clean.ts`, `sequence.test.ts`, `devDependencies`, `parse.ts`, `pipeline.ts`, `package.json`, `classify.test.ts`, `tsetmc.ts`, `daily.ts`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `time.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09745293466223699 - nodes in this community are weakly interconnected._
