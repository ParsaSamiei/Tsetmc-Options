# TSETMC Options Tick Platform — AI / Coding-Agent Instructions

Purpose: this file is the entry point for any AI coding assistant (Claude Code, Cursor, etc.)
working on this repo. Read this first, then the other docs in this folder as needed for the task
at hand.

## Project in one paragraph

University course project (IUST, "Trading Algorithms", **Phase 1**) built by **one student working
alone**. Goal: a dockerized web platform that discovers, crawls, stores, cleans and serves **tick
data** (every individual trade, with exact time, price and volume) for the **Iranian options
market** from TSETMC, covering **25 underlying assets** and all their option contracts (active and
expired) from 1402 (2023) onward. The platform has a crawler, a Postgres database, a backend API
and a Persian (RTL) frontend. Phase 2 (AI research on this data: NLP, volatility smile, RL) is
**out of scope** here; this project only has to deliver clean, trustworthy data and a platform to
browse it.

## Doc index

| File                           | Covers                                                                 |
| ------------------------------ | ---------------------------------------------------------------------- |
| `01-project-overview.md`       | course context, glossary, scope levels, grading, deadlines             |
| `02-tsetmc-api.md`             | what is known about the TSETMC API, discovery protocol, fixtures       |
| `03-architecture.md`           | monorepo layout, components, data flow, tech choices, disk budget      |
| `04-database-schema.md`        | Prisma schema and design rules                                         |
| `05-crawler.md`                | job queue, rate limiting, retries, raw storage, laptop concerns        |
| `06-cleaning-quality.md`       | parsing, time conversion, validation, quality report, candles          |
| `07-backend-api.md`            | HTTP endpoints, pagination, validation                                 |
| `08-frontend.md`               | pages, Persian/RTL rules, charts, Jalali dates                         |
| `09-development-guidelines.md` | code style, testing, git, AI-usage disclosure                          |
| `10-local-setup-mac-docker.md` | macOS + Docker setup, env vars, sleep/disk handling                    |
| `11-roadmap.md`                | ordered steps with acceptance criteria and calendar                    |
| `12-design-system.md`          | colors, type, components, motion, copy, and the anti-AI-look checklist |

## Environment facts

- Developer machine: **a MacBook (macOS)**. Everything, including the full multi-day crawl and the
  database, runs on this one laptop. There is **no VPS**.
- Free disk for all project data: **under 50 GB**. Disk is a hard constraint (see
  `03-architecture.md` "Disk budget").
- Network: `tsetmc.com` opens **directly** from the Mac, and using a VPN is also fine.
- **Goal level: Excellent** (see `01-project-overview.md`): all 25 underlyings, 1402 to today, ticks
  matching the daily trade count on at least 98% of days, plus unified sequences. Work in stages
  (Pass → Target → Excellent) and never start with the hard version.
- UI language: **Persian only (RTL)**. Code, comments, commit messages and docs are in English.
- The developer works with Next.js, TypeScript, Prisma and PostgreSQL already; the crawler is new
  territory for them, so explain crawler decisions plainly.

## Non-negotiable constraints (do not violate without explicit human sign-off)

1. **Stack is fixed**: Next.js (App Router) + React + TypeScript (`strict`) + Prisma + PostgreSQL.
   The crawler is **TypeScript on Node** in the same repo and uses the same Prisma schema. No
   Python in Phase 1.
2. **Raw responses are sacred.** Save every HTTP response body **unchanged** (gzip) before doing
   anything with it. Every derived table (ticks, candles, quality) must be rebuildable from the raw
   files without touching the network.
3. **Be polite to TSETMC.** At most **8 requests/second** (the measured live ceiling, 2026-11-12;
   the owner signed off raising the original ~2 req/s cap — see `docs/api-findings.md` "Rate
   limiting"). The default is 6 req/s (`REQUEST_DELAY_MS=167`), one step below the ceiling; the
   env floor is 125 ms. Sequential by default, pause between requests, exponential backoff on
   errors. Heavy crawling only **outside 09:00–12:30 Asia/Tehran**. If the site blocks us
   (HTTP 403/429, captcha page, HTML instead of JSON): **stop and tell the human** (who informs
   the course mentor). Never use proxies, IP rotation, or any block bypass.
4. **Never guess** API endpoints, field names, or field meanings. Verify against a real response
   saved into `fixtures/`. If you cannot verify, say so and ask. See `02-tsetmc-api.md`.
5. **Honest data.** Gaps, mismatches and failures are recorded and reported, never hidden or
   silently interpolated. The quality report is a first-class deliverable.
6. **Simple and explainable.** The student must be able to explain every file in an oral defense.
   Prefer boring, readable code over clever abstractions. Do not add a dependency without a reason
   stated in the commit message.
7. **Disk-aware.** The crawler refuses to run when free disk is below the configured guard (default
   10 GB). Measure real sizes early and extrapolate before launching the full crawl.
8. **Times**: API gives Tehran local time; store UTC (`timestamptz`). Iran is UTC+3:30 with no DST.
9. **Out of scope**: authentication, user accounts, payments, trading, an admin CMS, and **tick data
   of the 25 underlying stocks** (the crawler fetches option contracts only). The app is a local
   tool: read-only data browsing plus a **crawl control page** (status, start, pause). With no login,
   the web server is reachable from localhost only and control endpoints check the request origin
   (see `07-backend-api.md`).
10. **Secrets** live in `.env` (never committed); commit only `.env.example`.
11. **Final deliverable runs with Docker**: from a clean machine, `docker compose up --build`
    must give a working app (see `10-local-setup-mac-docker.md`).

## How to work

- Work **one roadmap step at a time** (`11-roadmap.md`). After each step: say what you did, how to
  run and test it, and what the next step is. Then **wait for the human's "go"**.
- Before writing code for a step, read the relevant doc. If a decision changes, **update the doc
  in the same change** (especially `02-tsetmc-api.md` and `04-database-schema.md`).
- Test every stage on a **small fixture first**, then on a small real slice, then on everything.
- Give **full files** rather than diffs unless the human asks for patches.
- Use feature branches and small, single-concern commits (Conventional Commits). Never commit
  directly to `main`.
- When unsure about a product decision (not a technical one), stop and ask.
- If the human's request has a problem, push back with a clear technical reason.
- Keep `README.md` current, including the **AI usage disclosure** section (course requirement).

## Who does what, and using different AI tools

The AI tool may change during the project (Claude Code, Cursor, another agent, or plain chat), so
these docs do not assume one. Two modes:

- **Mode A: agent with a shell on the Mac** (e.g. Claude Code): the AI edits files, runs tests and
  commands, and probes the API politely (a few requests, never a crawl) during Step 1.
- **Mode B: chat only**: the AI gives **complete files and exact commands**; the human runs them and
  pastes back the output or errors. Keep each step small and wait for the pasted output before
  continuing. For API probing, write a `scripts/probe.sh` the human runs.

In both modes the AI keeps `docs/api-findings.md` current. The **human** decides scope questions,
exports a browser HAR file if endpoint discovery by curl fails (see `02-tsetmc-api.md`), contacts the
mentor if the site blocks the crawler, reviews every PR, and must be able to explain all code.

Tip: put a root file `AGENTS.md` (and `CLAUDE.md` if using Claude Code) in the repo containing one
line: "Read `docs/00-ai-instructions.md` first and follow it." Agents then pick the docs up
automatically. In chat mode, paste `00-ai-instructions.md` plus the doc for the current step.

## Definition of done for any step

- Runs on the Mac with the documented commands; relevant tests pass.
- Typecheck and lint pass; no console errors/warnings.
- Tested on a fixture; for data steps, also tested on a real small slice with numbers reported.
- Docs updated if behaviour or schema changed.
- UI work: Persian, RTL, responsive from 360 px to wide desktop, skeleton loading for every data
  area, empty/error states handled, no heavy queries in the request path (see `08-frontend.md`),
  styled only with the tokens in `12-design-system.md`, and the **anti-AI checklist** there has been
  run (the UI must not look or sound AI-generated).

## First message to give the AI

> Read every file in `docs/`, starting with `00-ai-instructions.md`. Summarize your understanding
> in at most 15 lines, list any questions or conflicts you found in the docs, and then start
> **Step 0** from `11-roadmap.md`. Do not start Step 1 until I say go.
