# Roadmap (Phase 1, solo)

Work **one step at a time**, in order. Each step ends with its acceptance check; the human says "go"
before the next step. Dates assume today is 26 Mehr 1405 (Oct 18 2026).

**Critical path**: crawler stable → start the full crawl → build everything else while it runs.

## Status (27 Oct 2026)

Done with acceptance evidence: **0, 1, 2, 3, 4, 5, 6, 7, 9, 10**. Step 4's measurements are in
`docs/measurements.md` (20-request polite probe: 128.7 req/min, 647 B gzipped per tick response). Step 7
was verified with 36 screenshots (6 routes × 3 widths × 2 themes) and Lighthouse on the production build.
Step 10's clean-clone check ran in an isolated Compose project with its own empty volume and passed —
after fixing a real defect it exposed: the image build prerendered DB-backed pages, which is impossible
without a database, so those pages are `force-dynamic` now (`10-local-setup-mac-docker.md`).

Step 11 is drafted: demo script, architecture diagram, report outline and the file-by-file rehearsal in
`docs/13-demo-and-report.md`. Rehearsal (speaking it out loud) is still the human's job.

**Not done: Step 8** (the real 1404 crawl, then 1403/1402) — it is the human's call at the disk gate,
and the calendar's Nov 1 decision date is close. Step 4's "start the 1404 crawl and let it run" therefore
still hangs open: everything downstream of it (cleaner coverage, quality numbers, the report's coverage
table) is waiting on that decision.

## Follow-ups after Step 10 (27 Oct 2026)

Two changes the human asked for once the app was running on their own machine:

- **Queueing from the UI.** `/crawl` now has a form over `POST /api/crawl/enqueue` that previews a date
  range (counts per kind, ETA, queue length) and then writes the `CrawlJob` rows through the same
  `enqueueRange` the `plan` command uses. The web still performs zero HTTP requests to TSETMC; a worker
  process remains the only thing that fetches.
- **`CRAWL_SCHEDULE` left empty.** The overnight-window rule was dropped at the human's explicit
  request, because they start and stop the crawl themselves. `docs/00` guards that are not configuration
  switches — the Tehran 09:00–12:30 market-hours blackout and the 125 ms floor between requests — were
  kept, and `--ignore-market-hours` is still absent from the UI.

## Follow-ups after Step 10 (12 Nov 2026)

- **The app documents itself.** `/docs` renders the repository's own `docs/*.md` (a hand-written
  markdown parser in `src/lib/markdown.ts`, no new dependency, `docs/` copied into the runner image),
  and `/cookbook` gives every one of the 18 API endpoints a page with a parameter table, the response
  shape and a try-it panel that runs the request against the same origin. The two write endpoints are
  shown as `curl` only — the queue form and Start/Pause on `/crawl` keep the preview-and-confirm gate.
  `cookbook.test.ts` and `docsLibrary.test.ts` fail if a route handler, a parameter or a document
  loses its page, so the cookbook cannot drift away from the API it describes.

## Follow-ups after Step 10 (26 Nov 2026)

- **Full-dataset quality, 1403 onward.** The crawl database now holds 254k quality rows, 81.7M
  ticks and 246k raw files. `npm run crawler -- quality --from 2024-03-20` re-wrote
  `data/exports/quality-summary.md` and `quality-gaps.csv` for 1403–1405 only: 99.86% day coverage,
  99.79% match ratio, 468 flagged contract-days. 1402 and earlier are excluded from that report by
  an explicit date scope carried through every aggregate and the cache key. Migration `0005` adds
  `QualityReport(date)` so the scoped queries do not scan the whole table.
- **Bulk loader and indexes.** The `COPY ... FROM STDIN` path in `crawler/src/copy.ts` is what loaded
  the 81.7M ticks; the live database has `Tick_pkey`, `Tick_ts_idx` (migration `0002`) and the new
  `QualityReport_date_idx`. Monthly partitioning remains deliberately optional (`04`).
- **REST API v1 + OpenAPI.** All 18 endpoints are served under `/api/v1/*` via rewrites over the
  existing handlers; `/openapi.json` (alias `/api/v1/openapi.json`) returns a generated OpenAPI 3.1
  document from the cookbook catalogue, with drift tests in `openapi.test.ts`.

## Step 0 — Scaffold (1 day)

- Repo, README skeleton (with AI usage disclosure), `.env.example`, `.nvmrc`, ESLint/Prettier/Husky.
- Next.js app (RTL layout "hello"), Prisma init, Docker Compose with `db` + `web`.
- Design tokens from `12-design-system.md` as CSS variables (dark base, light via media query),
  Tailwind mapped to them, Vazirmatn self-hosted, shared `Skeleton` primitive.
- Trello board and GitHub repo links in README.

**Accept**: `docker compose up --build` shows the hello page; `npm run dev` works; CI passes.

## Step 1 — API exploration (1–2 days)

- Follow the discovery protocol in `02-tsetmc-api.md` (curl probing, HAR fallback).
- Save 5–10 real responses to `fixtures/` including an empty day.
- Write `docs/api-findings.md`; update `02` and `04` to match reality.

**Accept**: three previously UNKNOWN endpoints identified, field tables written, fixtures saved,
the open checklist in `02` answered or explicitly marked unresolved.

## Step 2 — Instrument registry (3–4 days)

- `discover` over trading days from 1402 (or from the 1404 slice first), `info`, classifier,
  underlying linking (25 underlyings), `Instrument` + `Underlying` tables.
- Test the classifier with real fixtures; confirm expired contracts appear.

**Accept**: counts of instruments seen/classified/unlinked; all 25 underlyings present; sample
contracts match the website.

## Step 3 — Daily history (1–2 days)

- `daily` command and `DailyBar` for all discovered options; `plan` command that enqueues `TICKS`
  jobs only for days with trades.

**Accept**: number of planned tick jobs known (this gives the real crawl size and ETA).

## Step 4 — Crawler core (4–5 days) ← critical path

- Queue, rate limiter, backoff, resume, raw gzip store, guards (disk, market hours, local schedule,
  circuit breaker), logging, `status`.
- Worker mode `work` with the `CrawlControl` row, heartbeat and `--autostart` (the web Start/Pause
  buttons arrive in Step 7).
- Mock-server tests; then `crawl --limit 200` on real data; **record measurements** (bytes/response,
  bytes/tick, req/min, failures) and update the disk estimate.
- Then start the **1404 crawl** and let it run (`caffeinate`).

**Accept**: crash/sleep → resume works; measured disk plan fits; crawl running unattended.

## Step 5 — Cleaning and quality (3–4 days, parallel to the crawl)

- Parser, time conversion, validation, `Tick` bulk load via `COPY`, `QualityReport`, `quality` CLI.

**Accept**: real-slice clean passes tests; coverage and match numbers printed; honest gap list.

## Step 6 — Backend API (2–3 days)

- Endpoints from `07-backend-api.md` with validation and tests; seed dataset.

**Accept**: all endpoints return correct data on seed and real data; caps enforced.

## Step 7 — Frontend (3–4 days)

- Pages from `08-frontend.md`: overview, instruments, contract page with chart, quality, crawl status with Start/Pause
  controls (`CrawlControl`, see `05` and `07`).

**Accept**: usable end to end in Persian/RTL on the real database; responsive at 360/768/1024/1440 px;
skeletons on every data area; Lighthouse targets from `08-frontend.md` checked and recorded.

## Step 8 — Extend coverage to 1403 and 1402 (required for Target and Excellent)

- Pass the **disk gate** in `03-architecture.md`, then crawl 1403 then 1402; decide with the human. Re-run clean + quality.

**Accept**: coverage numbers per level (Pass/Target) reported honestly.

## Step 9 — Unified sequence (required for the Excellent goal, 2–3 days)

- Candles (M1/M5/M15/H1), last-known-premium endpoint/widget, **chain** and **stream** queries,
  endpoints and the `/chain` page (definitions in `06`, confirm with the TA).

## Step 10 — Docker finish (1–2 days)

- Full Compose (db, migrate, web, seed, crawler profile), pinned versions, README, clean-clone test.

**Accept**: reproducibility check in `10-local-setup-mac-docker.md` passes.

## Step 11 — Report and presentation (last 3 days)

- Demo script, architecture diagram, measured numbers, known gaps, 6–8 page report outline.
- Rehearse explaining every file; be ready for a live small change.

## Calendar

| Dates (Gregorian) | Focus                                                                           |
| ----------------- | ------------------------------------------------------------------------------- |
| Oct 18–21         | Steps 0–1: scaffold, API discovery, fixtures                                    |
| Oct 21–27         | Steps 2–3: registry, daily history, **planned job count**                       |
| **by Oct 28**     | **Sprint 1 review: registry + crawler working on a sample + demo**              |
| Oct 26–Nov 1      | Step 4 hardening; **start the 1404 crawl**; measure bytes and rates             |
| **Nov 1**         | **Decision date**: disk gate passed? crawl capacity enough? else downgrade goal |
| Nov 1–8           | 1403/1402 crawl continues; Steps 5–7 and 9 while it runs                        |
| Nov 8–11          | Step 10 Docker finish, Step 11 report and rehearsal; **presentation Nov 11**    |

Crawl capacity check: at 2 requests/second the crawler makes **7,200 requests per hour of actual
running**. The laptop is available only overnight and part of the day, so assume about **10–12
running hours per day, roughly 72,000–86,000 requests/day** (replace with your real hours; the Tehran
09:00–12:30 window reduces this further when it overlaps your available hours). Step 3 gives the real
number of planned tick jobs. Example: the course's ~500,000-request estimate would take about 6–7 days
at that rate, not ~3. Compare the real job count with the days left before committing to Excellent.

## If you fall behind

Cut in this order: 1) extra candle timeframes, 2) frontend polish, 3) downgrade the goal on the **Nov 1 decision date**: Excellent → Target → Pass.
Do it deliberately and write the reason in the report.

**Never cut**: the quality report, honest gap reporting, Docker reproducibility, raw storage.

## Sprint 1 demo checklist (Oct 28)

- [ ] Repo + Trello with PR/card evidence
- [ ] `docs/api-findings.md`
- [ ] Instrument registry with counts
- [ ] Crawler running on a real sample, with a measured request rate and a resume demonstration
- [ ] Planned total crawl size and ETA
