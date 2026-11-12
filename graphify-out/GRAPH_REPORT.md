# Graph Report - tsetmc-options (2026-11-12)

## Corpus Check

- 193 files · ~293,550 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: (none) 5, .gz 5, .woff2 3)

## Summary

- 1205 nodes · 3221 edges · 78 communities (68 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 75 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness

- Built from commit: `416c08f2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)

- work.ts
- handlers.ts
- time.ts
- services
- queue.ts
- crawl.test.ts
- vitest
- info.ts
- jsonResponse
- check
- CrawlPanel.tsx
- PageShell
- formatNumber
- db.ts
- sequence.test.ts
- yyyymmddToUtcDate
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
- guards.ts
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
- parseQuery
- listUnderlyings
- postcss.config.mjs
- prettier.config.mjs
- getCandles
- parse.ts
- instruments/page.tsx
- daily.ts
- quality/page.tsx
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
- discover.ts
- lastDay.ts

## God Nodes (most connected - your core abstractions)

1. `formatNumber()` - 44 edges
2. `yyyymmddToUtcDate()` - 36 edges
3. `@prisma/client` - 33 edges
4. `vitest` - 32 edges
5. `prisma` - 27 edges
6. `fa` - 27 edges
7. `jsonResponse()` - 26 edges
8. `runWorker()` - 24 edges
9. `PageShell()` - 23 edges
10. `formatYyyymmdd()` - 22 edges

## Surprising Connections (you probably didn't know these)

- `Docker Compose services` --references--> `seed()` [INFERRED]
  docs/10-local-setup-mac-docker.md → crawler/src/clean.test.ts
- `Seed (implemented)` --references--> `seed()` [INFERRED]
  docs/10-local-setup-mac-docker.md → crawler/src/clean.test.ts
- `Loading states: skeletons everywhere` --references--> `Skeleton()` [INFERRED]
  docs/08-frontend.md → src/components/Skeleton.tsx
- `Step 0 — Scaffold (1 day)` --references--> `Skeleton()` [INFERRED]
  docs/11-roadmap.md → src/components/Skeleton.tsx
- `Open question: what "unified sequence" means` --references--> `Tick` [INFERRED]
  docs/01-project-overview.md → src/components/TickTable.tsx

## Import Cycles

- None detected.

## Communities (78 total, 10 thin omitted)

### Community 0 - "work.ts"

Cohesion: 0.13
Nodes (36): cmdStatus(), run(), allowedKinds(), runWorker(), sleep(), withPostProcessHeartbeat(), WorkerRunOptions, blockedMessage() (+28 more)

### Community 1 - "handlers.ts"

Cohesion: 0.11
Nodes (28): CANDLE_LIMIT, CandlesInput, candlesQuery, ChainInput, chainQuery, controlBody, ControlInput, coverageQuery (+20 more)

### Community 2 - "time.ts"

Cohesion: 0.11
Nodes (36): at(), day(), jalaliWeekday(), Badge(), Coverage, CoveragePanel(), Day, dayLabel() (+28 more)

### Community 3 - "services"

Cohesion: 0.29
Nodes (6): command, profiles, services, seed, volumes, pgdata

### Community 4 - "queue.ts"

Cohesion: 0.15
Nodes (17): CliFlags, Worker mode, schedule and web control, envSchema, loadEnv(), base, dailyJobKey(), configuredReqPerSec(), countDailyToQueue() (+9 more)

### Community 5 - "crawl.test.ts"

Cohesion: 0.14
Nodes (21): makeLoopContext(), selectedKinds(), KEY, prepare(), servers, tempDirs, TICKS_BODY, createFetcher() (+13 more)

### Community 6 - "vitest"

Cohesion: 0.08
Nodes (41): binnedCte(), bucketFilter(), buildCandles(), CandleRange, CandleSummary, dayBounds(), TRADES, tickFilter() (+33 more)

### Community 7 - "info.ts"

Cohesion: 0.15
Nodes (23): delay(), Fetched, FetchFn, fixtureInfoBody(), ingestWatch(), KNOWN_INFO, loadInfoBody(), loadWatchBody() (+15 more)

### Community 8 - "jsonResponse"

Cohesion: 0.26
Nodes (15): zod, asJson(), badRequest(), conflict(), forbidden(), isSameOrigin(), jsonResponse(), LOOPBACK (+7 more)

### Community 9 - "check"

Cohesion: 0.08
Nodes (25): env, runs-on, services, steps, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER (+17 more)

### Community 10 - "CrawlPanel.tsx"

Cohesion: 0.11
Nodes (29): As built (Step 7), Components (keep few, reuse), react, Action, CrawlPanel(), faDigits(), failureColumns, Measure() (+21 more)

### Community 11 - "PageShell"

Cohesion: 0.24
Nodes (19): ChainLoading(), CrawlLoading(), CrawlPage(), metadata, InstrumentLoading(), InstrumentsLoading(), HomeLoading(), QualityLoading() (+11 more)

### Community 12 - "formatNumber"

Cohesion: 0.26
Nodes (15): Language and RTL rules, Bar(), change(), dynamic, HomePage(), LastDayPanel(), Line(), percent() (+7 more)

### Community 13 - "db.ts"

Cohesion: 0.16
Nodes (11): main(), OUT_DIR, write(), POST(), POST(), GET(), GET(), globalForPrisma (+3 more)

### Community 14 - "sequence.test.ts"

Cohesion: 0.15
Nodes (16): GET(), GET(), getStream(), getTicks(), decodeTickCursor(), encodeTickCursor(), TickCursor, ChainRow (+8 more)

### Community 15 - "yyyymmddToUtcDate"

Cohesion: 0.17
Nodes (17): AHROM, seed(), ZHAROM, AHROM, fixture(), seedRawFile(), ZHAROM, gzipPath() (+9 more)

### Community 16 - "Tick"

Cohesion: 0.14
Nodes (18): candles(), clean(), Database Schema, Notes, Prisma schema (draft), Stack and rules, One command: crawl, then clean, then candles, Stages (CLI commands) (+10 more)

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

Cohesion: 0.31
Nodes (6): metadata, RootLayout(), vazirmatn, links, navClass(), SiteHeader()

### Community 21 - "registry.ts"

Cohesion: 0.16
Nodes (17): fixtureRegistryReport(), linkInstruments(), Classification, OptionKind, parseOptionName(), fixtures, jalaliToGregorian(), jalaliYmdToIso() (+9 more)

### Community 22 - "time.ts"

Cohesion: 0.13
Nodes (20): ChainLine, ChainPage(), dynamic, isClock(), jalali(), Leg(), Search, Answer (+12 more)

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

### Community 27 - "notFound"

Cohesion: 0.12
Nodes (18): GET(), GET(), GET(), GET(), GET(), GET(), notFound(), getChain() (+10 more)

### Community 28 - "Local Setup (macOS + Docker)"

Cohesion: 0.18
Nodes (10): Daily development workflow, Disk setup (do this before the big crawl), Docker Compose services, Environment variables (`.env.example`), Local Setup (macOS + Docker), Long crawls on a MacBook, Prerequisites, Reproducibility check (Step 9/10) — run 2026-10-27, passed (+2 more)

### Community 29 - "cli.ts"

Cohesion: 0.20
Nodes (34): cmdCandles(), cmdClean(), cmdCrawl(), cmdDaily(), cmdDiscover(), cmdInfo(), cmdPlan(), cmdQuality() (+26 more)

### Community 30 - "Design System"

Cohesion: 0.17
Nodes (11): Accessibility floor, Anti-AI checklist (run before finishing any UI work), Charts, Color tokens, Components, Design System, Motion, Spacing, radius, layout (+3 more)

### Community 31 - "Crawler"

Cohesion: 0.17
Nodes (11): Circuit breaker (blocked handling), Crawler, Disk and laptop concerns (MacBook), Environment variables used, Job queue behaviour, Logging and progress, Market-hours guard, Rate limiting and backoff (+3 more)

### Community 32 - "guards.ts"

Cohesion: 0.31
Nodes (7): Rate limiting (measured), backoffMs(), CircuitState, classifyHttpBody(), isTehranMarketHours(), noteOutcome(), tehranWallClock()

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

### Community 41 - "[id]/page.tsx"

Cohesion: 0.15
Nodes (22): next, Daily(), dayLabel(), DayQuality(), Days(), dynamic, Header(), InstrumentPage() (+14 more)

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

### Community 51 - "worker.ts"

Cohesion: 0.15
Nodes (18): asCrawlError(), CrawlError, ErrorKind, ClaimedJob, yyyymmddOf(), logLine(), LoopResult, processOneJob() (+10 more)

### Community 53 - "parseQuery"

Cohesion: 0.32
Nodes (6): GET(), GET(), parseQuery(), getInstruments(), getQualityGaps(), instrumentByInsCode()

### Community 54 - "listUnderlyings"

Cohesion: 0.50
Nodes (4): GET(), getUnderlyings(), resolveUnderlying(), listUnderlyings()

### Community 59 - "getCandles"

Cohesion: 0.50
Nodes (4): GET(), dayRange(), getCandles(), listCandles()

### Community 60 - "parse.ts"

Cohesion: 0.18
Nodes (19): fixtures, asInsCode(), DailyListResponse, HistoryInDayResponse, InstrumentInfoResponse, nullableNumber(), optionalString(), OptionWatchResponse (+11 more)

### Community 62 - "instruments/page.tsx"

Cohesion: 0.15
Nodes (15): dynamic, InstrumentsPage(), List(), pageHref(), Search, EnqueueForm(), etaLabel(), Kind (+7 more)

### Community 63 - "daily.ts"

Cohesion: 0.22
Nodes (15): fixtureDailyBody(), KNOWN_DAILY, loadDailyBody(), processDaily(), toInt(), upsertDailyBars(), dailyRelative(), maxDate() (+7 more)

### Community 64 - "quality/page.tsx"

Cohesion: 0.13
Nodes (19): BAR_TONE, dynamic, gapReason(), percent(), QualityPage(), Row(), Search, STATUSES (+11 more)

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

### Community 76 - "src/clean.ts"

Cohesion: 0.08
Nodes (44): cleanTicks(), dailyCounts(), dayRange(), listTickFiles(), reportMissingRaw(), TickFile, copyTicks(), field() (+36 more)

### Community 77 - "crawler"

Cohesion: 0.25
Nodes (8): depends_on, profiles, restart, volumes, migrate, condition, depends_on, crawler

### Community 79 - "discover.ts"

Cohesion: 0.20
Nodes (16): fixtureDiscoverPath(), loadOfflineBody(), processDiscoverDay(), discoverRelative(), readGzip(), applyInstrumentInfo(), upsertFromDiscoverRow(), upsertUnderlyingSeeds() (+8 more)

### Community 82 - "lastDay.ts"

Cohesion: 0.22
Nodes (9): Crawl page behaviour, Overview page behaviour, Pages, DayTotals, isoDay(), lastCrawlDay(), LastDay, LastDayContract (+1 more)

## Knowledge Gaps

- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `info.ts` to `work.ts`, `handlers.ts`, `queue.ts`, `vitest`, `db.ts`, `sequence.test.ts`, `yyyymmddToUtcDate`, `time.ts`, `package.json`, `dependencies`, `notFound`, `cli.ts`, `worker.ts`, `parse.ts`, `daily.ts`, `quality/page.tsx`, `getCrawlCoverage`, `src/clean.ts`, `discover.ts`, `lastDay.ts`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `formatNumber()` (e.g. with `As built (Step 7)` and `Language and RTL rules`) actually correct?**
  _`formatNumber()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `work.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12513842746400886 - nodes in this community are weakly interconnected._
- **Why does `Tick` connect `Tick` to `Frontend`, `CrawlPanel.tsx`, `Architecture`, `DailyBar`, `Measurements`, `Demo script and report outline (Step 11)`, `lastDay.ts`, `Project Overview`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **Should `handlers.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10804597701149425 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `work.ts`, `guards.ts`, `time.ts`, `queue.ts`, `crawl.test.ts`, `jsonResponse`, `[id]/page.tsx`, `src/clean.ts`, `yyyymmddToUtcDate`, `devDependencies`, `registry.ts`, `package.json`, `notFound`, `parse.ts`, `daily.ts`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `time.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10512820512820513 - nodes in this community are weakly interconnected._
