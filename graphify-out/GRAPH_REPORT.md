# Graph Report - tsetmc-options (2026-11-14)

## Corpus Check

- 220 files · ~318,772 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: (none) 5, .gz 5, .woff2 3)

## Summary

- 1402 nodes · 3868 edges · 73 communities (63 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 91 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness

- Built from commit: `416e7a24`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)

- cli.ts
- handlers.ts
- time.ts
- services
- ApiTryIt.tsx
- @prisma/client
- docsLibrary.ts
- db.ts
- jsonResponse
- check
- CrawlPanel.tsx
- PageShell
- src/clean.ts
- quality/page.tsx
- sequence.test.ts
- [id]/page.tsx
- Frontend
- compilerOptions
- devDependencies
- Roadmap (Phase 1, solo)
- formatNumber
- Demo script and report outline (Step 11)
- work.test.ts
- package.json
- dependencies
- Project Overview
- tsetmc-options
- Local Setup (macOS + Docker)
- getCandles
- Design System
- Crawler
- ingest.ts
- Development Guidelines
- API findings
- counts
- scripts
- seed.ts
- TSETMC Options Tick Platform — AI / Coding-Agent Instructions
- eslint.config.mjs
- TSETMC API — Knowledge Status and Discovery Protocol
- Architecture
- migrate
- DailyBar
- dev.ts
- Measurements
- lib/candles.ts
- probe.sh
- AGENTS.md
- prettier-plugin-tailwindcss@0.6.14
- handlers.test.ts
- postcss.config.mjs
- prettier.config.mjs
- next
- parse.ts
- daily.ts
- SchemaDiagram.tsx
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
- lastDay.ts
- vitest
- listUnderlyings
- Unified sequence (Excellent level)

## God Nodes (most connected - your core abstractions)

1. `formatNumber()` - 57 edges
2. `fa` - 42 edges
3. `vitest` - 39 edges
4. `yyyymmddToUtcDate()` - 39 edges
5. `@prisma/client` - 36 edges
6. `PageShell()` - 35 edges
7. `prisma` - 28 edges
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

## Communities (73 total, 10 thin omitted)

### Community 0 - "cli.ts"

Cohesion: 0.05
Nodes (115): cmdCandles(), cmdClean(), cmdCrawl(), cmdDaily(), cmdDiscover(), cmdInfo(), cmdIngest(), cmdPlan() (+107 more)

### Community 1 - "handlers.ts"

Cohesion: 0.10
Nodes (29): CANDLE_LIMIT, CandlesInput, candlesQuery, ChainInput, chainQuery, controlBody, ControlInput, coverageQuery (+21 more)

### Community 2 - "time.ts"

Cohesion: 0.17
Nodes (22): at(), day(), jalaliWeekday(), dayLabel(), JalaliDateField(), emit(), pickDay(), pickMonth() (+14 more)

### Community 3 - "services"

Cohesion: 0.29
Nodes (6): command, profiles, services, seed, volumes, pgdata

### Community 4 - "ApiTryIt.tsx"

Cohesion: 0.07
Nodes (57): CookbookPage(), dynamic, metadata, Method(), Row(), CookbookEndpointPage(), dynamic, FieldTable() (+49 more)

### Community 5 - "@prisma/client"

Cohesion: 0.12
Nodes (28): fixtureDiscoverPath(), loadOfflineBody(), processDiscoverDay(), CrawlError, ErrorKind, delay(), Fetched, FetchFn (+20 more)

### Community 6 - "docsLibrary.ts"

Cohesion: 0.08
Nodes (55): DocsPage(), dynamic, metadata, body(), Contents(), DocPageView(), dynamic, generateMetadata() (+47 more)

### Community 7 - "db.ts"

Cohesion: 0.12
Nodes (13): main(), OUT_DIR, write(), POST(), GET(), POST(), GET(), GET() (+5 more)

### Community 8 - "jsonResponse"

Cohesion: 0.21
Nodes (20): zod, GET(), asJson(), badRequest(), conflict(), forbidden(), isSameOrigin(), jsonResponse() (+12 more)

### Community 9 - "check"

Cohesion: 0.08
Nodes (25): env, runs-on, services, steps, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER (+17 more)

### Community 10 - "CrawlPanel.tsx"

Cohesion: 0.08
Nodes (34): As built (Step 7), react, Badge(), Coverage, CoveragePanel(), Day, LEGEND, Month (+26 more)

### Community 11 - "PageShell"

Cohesion: 0.19
Nodes (22): ChainLoading(), CookbookLoading(), CookbookEndpointLoading(), CrawlLoading(), CrawlPage(), metadata, DocsLoading(), InstrumentLoading() (+14 more)

### Community 12 - "src/clean.ts"

Cohesion: 0.08
Nodes (43): cleanTicks(), dailyCounts(), dayRange(), listTickFiles(), reportMissingRaw(), TickFile, copyTicks(), field() (+35 more)

### Community 13 - "quality/page.tsx"

Cohesion: 0.08
Nodes (36): Components (keep few, reuse), Daily(), dynamic, InstrumentsPage(), List(), pageHref(), Search, BAR_TONE (+28 more)

### Community 14 - "sequence.test.ts"

Cohesion: 0.15
Nodes (19): DAY, EXPIRY, GET(), GET(), getStream(), getTicks(), decodeTickCursor(), encodeTickCursor() (+11 more)

### Community 15 - "[id]/page.tsx"

Cohesion: 0.11
Nodes (31): next, dayLabel(), DayQuality(), Days(), dynamic, Header(), InstrumentPage(), Search (+23 more)

### Community 16 - "Frontend"

Cohesion: 0.12
Nodes (17): Database Schema, Notes, Prisma schema (draft), Stack and rules, Charts, Cookbook and documents pages, Crawl page behaviour, Data fetching (+9 more)

### Community 17 - "compilerOptions"

Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 18 - "devDependencies"

Cohesion: 0.11
Nodes (18): devDependencies, eslint@^9, lint-staged@16.1.6, prettier@3.6.2, prisma@6.16.2, tailwindcss@^4, @types/react@^19, @types/react-dom@^19 (+10 more)

### Community 19 - "Roadmap (Phase 1, solo)"

Cohesion: 0.11
Nodes (17): Calendar, Follow-ups after Step 10 (12 Nov 2026), Follow-ups after Step 10 (27 Oct 2026), If you fall behind, Roadmap (Phase 1, solo), Sprint 1 demo checklist (Oct 28), Status (27 Oct 2026), Step 0 — Scaffold (1 day) (+9 more)

### Community 20 - "formatNumber"

Cohesion: 0.10
Nodes (35): Language and RTL rules, ChainLine, ChainPage(), dynamic, isClock(), jalali(), Leg(), Search (+27 more)

### Community 21 - "Demo script and report outline (Step 11)"

Cohesion: 0.25
Nodes (7): Architecture, as built, Demo script (about 6 minutes), Demo script and report outline (Step 11), Demo setup (do this before the audience arrives), Likely questions and the honest answers, Rehearsal: one line per file, Report outline (6–8 pages)

### Community 22 - "work.test.ts"

Cohesion: 0.15
Nodes (17): KEY, prepare(), servers, tempDirs, TICKS_BODY, MockResponse, MockServer, startMockServer() (+9 more)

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

### Community 28 - "Local Setup (macOS + Docker)"

Cohesion: 0.18
Nodes (10): Daily development workflow, Disk setup (do this before the big crawl), Docker Compose services, Environment variables (`.env.example`), Local Setup (macOS + Docker), Long crawls on a MacBook, Prerequisites, Reproducibility check (Step 9/10) — run 2026-10-27, passed (+2 more)

### Community 29 - "getCandles"

Cohesion: 0.50
Nodes (4): GET(), dayRange(), getCandles(), listCandles()

### Community 30 - "Design System"

Cohesion: 0.17
Nodes (11): Accessibility floor, Anti-AI checklist (run before finishing any UI work), Charts, Color tokens, Components, Design System, Motion, Spacing, radius, layout (+3 more)

### Community 31 - "Crawler"

Cohesion: 0.12
Nodes (21): candles(), clean(), ingest(), Circuit breaker (blocked handling), Crawler, Disk and laptop concerns (MacBook), Environment variables used, Job queue behaviour (+13 more)

### Community 32 - "ingest.ts"

Cohesion: 0.21
Nodes (23): fixtureInfoBody(), ingestWatch(), KNOWN_INFO, loadInfoBody(), loadWatchBody(), processInfo(), dailyCodes(), discoverDays() (+15 more)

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

### Community 40 - "eslint.config.mjs"

Cohesion: 0.22
Nodes (6): compat, **dirname, eslintConfig, **filename, @eslint/eslintrc@^3, @eslint/eslintrc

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

Cohesion: 0.06
Nodes (26): clean, diff, [file, out, ...idxStr], first, header, hunks, lines, selected (+18 more)

### Community 47 - "Measurements"

Cohesion: 0.20
Nodes (9): Capacity extrapolation for one Jalali year, Clean-clone reproducibility check (2026-10-27), Cleaning and derived data (same day), Frontend (2026-10-27, production build against the crawled database), Live crawl slice (2026-10-27), Measurements, Rate-ceiling experiment (2026-11-12), Seed dataset (2026-10-27) (+1 more)

### Community 48 - "lib/candles.ts"

Cohesion: 0.12
Nodes (26): binnedCte(), bucketFilter(), buildCandles(), CandleRange, CandleSummary, dayBounds(), TRADES, tickFilter() (+18 more)

### Community 53 - "handlers.test.ts"

Cohesion: 0.14
Nodes (16): GET(), GET(), GET(), GET(), GET(), notFound(), getDaily(), getDays() (+8 more)

### Community 61 - "next"

Cohesion: 0.31
Nodes (6): metadata, RootLayout(), vazirmatn, links, navClass(), SiteHeader()

### Community 62 - "parse.ts"

Cohesion: 0.09
Nodes (42): fixtures, fixtureRegistryReport(), upsertUnderlyingSeeds(), upsertUnderlyingsFromDiscover(), upsertWatchUnderlyings(), Classification, classifyInstrument(), OptionKind (+34 more)

### Community 63 - "daily.ts"

Cohesion: 0.21
Nodes (17): fixtureDailyBody(), KNOWN_DAILY, loadDailyBody(), processDaily(), toInt(), upsertDailyBars(), dailyRelative(), maxDate() (+9 more)

### Community 64 - "SchemaDiagram.tsx"

Cohesion: 0.17
Nodes (14): DatabaseSchemaPage(), metadata, Anchor, ENUMS, Field, Group, GROUP_COLOR, GROUP_LABELS (+6 more)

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

### Community 77 - "crawler"

Cohesion: 0.25
Nodes (8): depends_on, profiles, restart, volumes, migrate, condition, depends_on, crawler

### Community 80 - "lastDay.ts"

Cohesion: 0.29
Nodes (7): Overview page behaviour, DayTotals, isoDay(), lastCrawlDay(), LastDay, LastDayContract, LastDayUnderlying

### Community 81 - "vitest"

Cohesion: 0.12
Nodes (28): AHROM, seed(), ZHAROM, buildRawStore(), fixture(), fixturePath(), AHROM, fixture() (+20 more)

### Community 83 - "listUnderlyings"

Cohesion: 0.28
Nodes (7): GET(), GET(), getChain(), getUnderlyings(), resolveUnderlying(), listUnderlyings(), optionChain()

### Community 88 - "Unified sequence (Excellent level)"

Cohesion: 0.40
Nodes (5): Chain and stream queries, Last known premium, Underlying price at each option trade (out of scope), Unified sequence (Excellent level), Working definitions (confirm with the TA)

## Knowledge Gaps

- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `@prisma/client` to `cli.ts`, `ingest.ts`, `handlers.ts`, `getCrawlCoverage`, `db.ts`, `src/clean.ts`, `quality/page.tsx`, `sequence.test.ts`, `lib/candles.ts`, `vitest`, `lastDay.ts`, `formatNumber`, `handlers.test.ts`, `package.json`, `dependencies`, `parse.ts`, `daily.ts`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `formatNumber()` (e.g. with `As built (Step 7)` and `Language and RTL rules`) actually correct?**
  _`formatNumber()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `cli.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05251935809673437 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `cli.ts`, `time.ts`, `ApiTryIt.tsx`, `@prisma/client`, `docsLibrary.ts`, `jsonResponse`, `src/clean.ts`, `sequence.test.ts`, `[id]/page.tsx`, `lib/candles.ts`, `devDependencies`, `handlers.test.ts`, `work.test.ts`, `package.json`, `parse.ts`, `daily.ts`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `handlers.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1032258064516129 - nodes in this community are weakly interconnected._
- **Why does `Tick` connect `Frontend` to `Architecture`, `DailyBar`, `quality/page.tsx`, `Measurements`, `lastDay.ts`, `Demo script and report outline (Step 11)`, `Unified sequence (Excellent level)`, `Project Overview`, `Crawler`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Should `ApiTryIt.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07319347319347319 - nodes in this community are weakly interconnected._
