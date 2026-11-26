# Frontend

Persian-only (RTL) UI inside the same Next.js app. Priority order: **correct and clear > fast >
pretty**. Hard requirements for every page: **responsive** (phone to wide desktop), **optimized**
(fast first load, no heavy work in the request path), and **skeleton loading states everywhere data
appears**. Visual identity (palette, type scale, components) is defined in `12-design-system.md`.

## Language and RTL rules

- Root layout: `<html lang="fa" dir="rtl">`. No locale routing, no i18n library.
- All UI strings live in one file `src/lib/fa.ts` (constants), not scattered in components.
- Use Tailwind **logical properties** (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `start-0`) rather
  than left/right, so RTL layouts are correct without hacks.
- Persian font: **Vazirmatn, self-hosted** (font files in the repo, loaded via `next/font/local`).
  Do **not** depend on Google Fonts or other external CDNs (they may be unreachable).
- **Numbers**: show Persian digits in text and tables via `Intl.NumberFormat('fa-IR')`; use thousands
  separators. Keep a single `formatNumber`/`formatPrice` helper. **Years are identifiers, not
  quantities**: format them without grouping (`formatYear` → ۱۴۰۵, never ۱٬۴۰۵).
- **Dates**: show Jalali dates via `Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone:
'Asia/Tehran' })`; no extra library needed. Keep one `formatJalali` helper in `src/lib/time.ts`.
  Time of day shown in Tehran local time (HH:mm:ss).
- API/URL/query values stay Gregorian ISO (`2025-03-21`); the UI converts at the edge. Date filters
  are three Jalali selects (year/month/day) posting a hidden ISO value — the instruments expiry
  range and the crawl enqueue from/to work this way — and month lengths and leap years come from
  `jalaliMonth`, so no date library is needed. Years start at 1401, where the dataset starts.
- **Charts stay LTR**: wrap chart containers in `dir="ltr"` (time axis runs left to right) while
  labels and surrounding text stay RTL.
- **Isolate machine tokens**: clock ranges, time zones, URLs, job keys and code are LTR runs. Never
  paste a raw API string (`09:00-12:30 Asia/Tehran`) into a Persian sentence — the bidi algorithm
  moves the punctuation and the colon, so the line reads backwards. Put the meaning in `fa.ts` as a
  Persian sentence with Persian digits (`بازار تهران ۰۹:۰۰ تا ۱۲:۳۰`) and keep the machine string out
  of the text; when it must appear, wrap just that token in `<span dir="ltr">`.
- **Time-of-day inputs are an explicit hour/minute pair** (`TimeField`), not `input[type="time"]`:
  the native control lays its segments out by the browser's own direction rules, so in an RTL page
  some browsers read it minute-first, and it shows Latin digits. The pair sits in a `dir="ltr"` row
  with Persian digits, so the order and the numerals match the rest of the UI.
- Sort Persian text with `localeCompare('fa')` where relevant.

## Responsive design (mobile-first)

- Build the ~360 px layout first, then expand. Use Tailwind's default breakpoints (`sm` 640, `md`
  768, `lg` 1024, `xl` 1280, `2xl` 1536). **Test at 360, 768, 1024 and 1440 px.**
- **No horizontal page scroll at any width.** Wide content (tables, charts) scrolls or adapts inside
  its own container.
- **Navigation**: top bar on desktop; on small screens collapse into a menu button with a sheet/drawer.
- **Filters** (instrument list, quality, chain): inline bar on desktop, a "filters" button opening a
  drawer on mobile; state lives in the URL query string so views are shareable and server-rendered.
- **Tables**: on small screens show the essential columns only (tick table: time, price, volume) or
  switch to stacked cards; secondary columns appear from `md` up. The instruments list keeps the
  strike with the contract name on phones: the strike column is hidden below `sm` and the value sits
  under the symbol, so a contract stays identifiable without horizontal scrolling.
- **Charts**: fill their container width, re-fit on resize (`ResizeObserver`), height adapts
  (e.g. ~280 px on phones, ~420 px on desktop); timeframe buttons wrap or scroll horizontally.
- Touch targets at least 44×44 px; use `min-h-dvh` (not `100vh`); fluid spacing; readable base font
  size (≥16 px body) so iOS does not zoom on inputs.
- Test both orientations of a phone and a narrow desktop window; RTL must stay correct at every size.

## Performance (optimized by default)

- **Server components by default**; client components only for real interactivity (chart, day
  selector, drawers). Keep client bundles small.
- **Lazy-load heavy libraries**: load `lightweight-charts` and `recharts` with `next/dynamic`
  (client-only) on the pages that need them, so they never land in the global bundle.
- **Never run `COUNT(*)` on `Tick` (or any huge table) during a page request.** Use cached/precomputed
  summaries: a small `summary` computed by the cleaner/`quality` command and read by the overview
  page, or the planner estimate (`pg_class.reltuples`) clearly labelled approximate. As built
  (2026-11-20), exact counts come from `QualityReport` — the cleaner writes each day's ticks and
  their count in one transaction (`06`) — and the overview streams its quality section through
  Suspense so the day panel is usable while the summary computes.
- **Aggregate pages were meant to use `revalidate` of a few minutes; as built they are
  `force-dynamic` instead** (see "As built (Step 7)" below). The reason is that `revalidate` makes Next
  prerender the page during `next build`, and the Docker image build has no database to read from. Since
  the queries are already cheap by the rule above, per-request rendering costs a few tens of ms and also
  keeps `/crawl` and the overview honest immediately after a crawl instead of up to five minutes stale.
  Read endpoints keep sending `Cache-Control: no-store` (see `07`), so the browser never caches data.
- Select only needed columns, avoid N+1 queries, paginate or cursor everything, cap payloads (see
  `07`), and add `EXPLAIN` checks for the tick range scan and the instrument list filters.
- Stream with **Suspense** so the page shell renders immediately and slow sections fill in.
- Fonts: self-hosted Vazirmatn via `next/font/local`, only the needed weights (e.g. 400, 500, 700),
  `display: swap`. No render-blocking external requests.
- Debounce text filters (~300 ms); prefetch links (Next default); avoid re-render storms in the tick
  table (virtualize or paginate; memoize rows).
- Targets (measure with Lighthouse on the production build against real data): **LCP < 2.5 s, CLS <
  0.1, INP < 200 ms**, Performance score ≥ 90 on the overview and contract pages. Run
  `@next/bundle-analyzer` once and record first-load JS size in the README.

## Loading states: skeletons everywhere

Every place that shows fetched data has a **skeleton that matches the final layout** (same heights
and widths), so there is no layout shift when data arrives.

- Route level: a `loading.tsx` in each route segment (`/`, `/instruments`, `/instruments/[id]`,
  `/quality`, `/chain`, `/crawl`).
- Section level: wrap each async server component in `<Suspense fallback={<…Skeleton />}>`.
- Client fetches (chart data, tick pages, day selector): show the skeleton while pending; never a
  blank area or a bare spinner. Spinners are allowed only inside buttons.
- Required skeletons: stat cards, filter bar, table rows (header kept, N placeholder rows), contract
  header, price chart area (with the timeframe buttons already visible), tick table, daily bars
  table, quality bars/charts, chain table, crawl status panels, and the instrument list on mobile
  (cards).
- One shared `Skeleton` primitive with a subtle shimmer; respect `prefers-reduced-motion` (static
  placeholder); works in light and dark themes.
- Accessibility: the loading region has `aria-busy="true"` and a visually hidden "در حال بارگذاری"
  label; skeleton shapes are `aria-hidden`.
- Skeleton, **empty** and **error** are three separate states. An error offers a retry button; an
  empty view explains why (see Data fetching below).

## Pages

| Route               | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                 | **last crawled day first**: the newest traded day (Jalali date + weekday), when its tick file landed, contracts/trades/volume/ticks with the day-over-day change, the ten busiest contracts, the call/put split, the most active underlyings and how complete the day is (tick files, cleaned, queued, mismatches, expiries). Below it the overview keeps its counts (underlyings, contracts, days with ticks, total ticks), coverage summary, link to quality and crawl status |
| `/instruments`      | filterable list: underlying, call/put, expiry range, strike range, search by symbol, "has ticks" toggle, expiry state (all / not-yet-expired / expired, relative to today in Tehran) and sorting by symbol or expiry ascending/descending (the expiry column header carries an arrow while an expiry sort is active); paginated table                                                                                                                                           |
| `/instruments/[id]` | contract page: header (symbol, underlying, type, strike, expiry), day selector (only days with ticks), price chart (intraday candles M1–H1 for the selected day, plus a «روزانه» view of the full traded daily history up to that day), tick table for the selected day, daily bars table, last-price-at-time widget                                                                                                                                                            |
| `/quality`          | data-quality dashboard: Pass/Target/Excellent checks, coverage by underlying and by month, status breakdown, worst-gaps table (links to contracts)                                                                                                                                                                                                                                                                                                                              |
| `/chain`            | option chain: choose underlying, expiry, day and time; strikes in the middle, Call premium on one side and Put on the other (last traded price as of that time, empty when no trade yet)                                                                                                                                                                                                                                                                                        |
| `/crawl`            | crawl status and control: worker state, clean/candle post-processing progress with a pace-based ETA, queue counts, rate, ETA, free disk, schedule, recent failures, Start/Pause buttons, a form that queues `DISCOVER_DAY`/`DAILY_HISTORY`/`TICKS` jobs for a date range or the last 5/10/30 traded days (preview first, then confirm), and a month calendar of crawled versus not-crawled trading days (click a day for its counts)                                            |
| `/databaseschema`   | interactive ER diagram of `prisma/schema.prisma`: the nine tables in three groups (registry, market data, crawl engine) with primary/foreign/unique key markers, declared relations as solid wires and `Tick`'s logical foreign key dashed, hover or click a table to trace its relations, the six enums below, and a link to the schema document                                                                                                                               |
| `/cookbook`         | API cookbook index: the 18 endpoints in five groups, the shared request rules, and six multi-step recipes whose steps link to the endpoint pages                                                                                                                                                                                                                                                                                                                                |
| `/cookbook/[slug]`  | one endpoint: parameter table (name / meaning / rules), a **try-it panel** that runs the request against this same origin and prints status, time, size and row count, the response shape, notes, the recipes that use it, related endpoints and the documents that explain the numbers                                                                                                                                                                                         |
| `/docs`             | documents index: every `docs/*.md` of this repository, grouped, with the section count per file                                                                                                                                                                                                                                                                                                                                                                                 |
| `/docs/[slug]`      | one document, rendered from the file on disk — English original, LTR article inside the RTL shell, table of contents, previous/next, and a note that this is the source text and not a translation                                                                                                                                                                                                                                                                              |

No login, no admin area, no user settings.

### Overview page behaviour

- The first panel is **the last crawled day**, not today: `lastCrawlDay()` takes the newest
  `DailyBar` date with `tradeCount > 0`, so an idle crawl says so instead of showing a stale day as
  current. The header also prints when the newest tick file landed (`RawFile.fetchedAt`, Tehran time).
- Four figures lead it — contracts traded, trades, volume, ticks stored — each with the change against
  the traded day before it (`+۶٫۱٪`), so a quiet day is visible without reading the numbers.
- Then the ten busiest contracts of that day (symbol links to the contract page, type, strike, expiry,
  last premium, premium change from the day's first trade, trades, volume), the call/put split by
  trades, the most active underlyings, and how complete the day is: tick files fetched out of the
  contracts that traded, contract-days cleaned, tick jobs still queued, mismatches, and how many of
  those contracts expire that day.
- Every aggregate is one indexed day (`DailyBar_date_idx`), and tick counts come from `QualityReport`
  rather than scanning `Tick` — the same reason the total-tick figure stays approximate.
- With no crawled day at all the panel keeps its heading and shows the empty state that points at the
  crawl queue form, so the page never renders a blank box.

### Crawl page behaviour

- Shows the worker state (running, paused, waiting for schedule, waiting for market hours, disk low,
  blocked, **worker not running**), queue counts per kind and status, requests per minute, ETA, free
  disk and the last 20 failures.
- Whenever the queue holds any job (`crawlProgress` is non-null), a **crawl progress** panel shows a
  progress bar for each kind — discover day, instrument info, daily history, ticks — with its
  done/total count, a pace-based ETA from the observed completions-per-minute in the recent log
  window, and that rate as a hint under the bar. A kind with work but no measured rate yet reads
  "measuring…", a finished kind reads "done", and the overall ETA is shown only when every
  unfinished kind has a measured pace; the panel also prints the measurement window. Under the
  intro it names the calendar span of the crawl — oldest to newest job date, in Jalali — so the
  reader sees which days the queue covers. Counts are
  cumulative over the queue's lifetime, so the bars reflect all fetched work, not just this run.
- While an offline clean/candle pass runs (`control.postProgress` is non-null), a **post-processing
  progress** panel shows the current stage, a progress bar and a pace-based ETA for each of cleaning
  (raw files) and candle building (rebuild steps), plus an overall ETA and the start/last-update
  times. A stage that has not finished its first unit reads "measuring…" rather than a guessed
  number, and a note explains the estimate improves as the pass runs. If the worker died mid-pass
  (progress present but `workerAlive` false) the panel says the figures are from the previous run.
  The panel disappears when the pass ends because the worker clears the column.
- Buttons: **Start** or **Pause** (only the one that applies), and **Clear block** only when blocked,
  behind a confirmation dialog that says to inform the mentor first. Buttons are disabled with a
  plain explanation when the worker is not running.
- Polls `/api/crawl/status` every 5 s while the tab is visible; skeleton on first load; the button
  state updates optimistically and rolls back with an error message if the request fails.
- State and action labels live in `fa.ts`.

### Cookbook and documents pages

Both pages read from the repository, not from a CMS — there is no admin area to keep in sync.

- `/docs` lists and renders the real `docs/*.md` files through `src/lib/docsLibrary.ts` (the file
  list, groups and Persian titles) and `src/lib/markdown.ts` (a ~350-line parser: headings, lists,
  tables, fences, quotes, inline code, links). No new dependency: the documents are our own, written
  to a known shape, and a `docsLibrary.test.ts` case fails if a file appears in `docs/` without a
  Persian title or a group. The renderer is exercised by `markdown.test.ts`.
- The markdown source is read at request time (`force-dynamic`), so `docs/` must exist in the runner
  image. `Dockerfile.web` copies it; if that line is ever dropped the page shows a Persian
  "documents folder missing" state instead of a stack trace.
- `/cookbook` is generated from `src/lib/cookbook.ts`, one `EndpointSpec` per route handler.
  `cookbook.test.ts` walks `src/app/api/**/route.ts` and fails when a handler has no catalogue
  entry, when a parameter has no Persian label, or when a recipe step cannot carry a required value
  out of the step before it. Adding an endpoint without a page is therefore a test failure, not a
  silent gap.
- **The try-it panel runs reads only.** Every `GET` endpoint has a run button that fetches the same
  URL the page shows. The two `POST` endpoints (`/api/crawl/control`, `/api/crawl/enqueue`) show the
  request and its `curl`, never a run button: enqueue can queue hundreds of thousands of jobs and
  control moves the worker, and the `/crawl` page already does both with a preview and a confirm.
  A write endpoint is marked `runnable: false` in the catalogue, and a test asserts that flag is
  exactly `method === "GET"` minus those two.
- The panel seeds itself from the live API (a contract that has ticks, its busiest day) so the first
  click returns rows rather than a 404, which also demonstrates the recipe chaining.
- Persian strings live in `fa.ts` under `cookbook` / `docs`; `cookbook.ts` owns structure and the
  JSON shapes. Both are `as const`, so an unknown slug or a missing translation is a compile error.
- An unknown slug (`/docs/nope`, `/cookbook/nope`) shows the Persian not-found page with links back to
  the real content. Because a `loading.tsx` boundary wraps each subtree, that page arrives as a streamed
  **200** rather than a 404 — the skeleton rule above is what costs the status code here, and neither
  page touches the database, so nothing stalls behind it. Removing either `loading.tsx` restores a real
  404; nothing else about the route changes.

## Components (keep few, reuse)

`DataTable` (sortable, paginated), `FilterBar`, `StatCard`, `PriceChart` (client component using
`lightweight-charts`), `DaySelector`, `QualityBadge` (status colors + text, not color alone),
`EmptyState`, `ErrorState`, `LoadingSkeleton`.

The documentation surface adds three: `Prose` + `InlineCode` (one inline renderer for both halves of
the app — the Persian UI strings that mention machine tokens and the English documents),
`MarkdownView` (block renderer for `docs/*.md`, LTR article inside the RTL shell) and `ApiTryIt`
(the only client island in the cookbook; everything else on those pages is a server component).

## Data fetching

- List and detail pages: **server components** calling `src/lib/queries/*` directly (no HTTP round
  trip to our own API).
- Interactive parts (chart timeframe, day selector, tick pagination): client components calling the
  `/api/...` endpoints.
- Tick table: **newest first, 50 rows to a page** with «صفحه قبل» / «صفحه بعد», not a "load more" that
  appends the day into one long table. The endpoint stays cursor-only (`07`), so the component
  remembers the cursor each page returned and asks for page _i_ with the cursor of page _i-1_; going
  back is a real page fetch, and only the current page is in the DOM. `order=desc` is what makes page 1
  the close of the session rather than its opening minute. The page number is a position — «از ۳۱»
  would need a `COUNT(*)` on `Tick`, which this section forbids — so the last page is labelled as such
  when its `nextCursor` comes back null, and the readout says «تازه‌ترین اول» so the direction is not a
  guess. Changing the day remounts the table (`key={day}`), so page 3 of one day is never shown as
  page 3 of the next.
- Every data view has **skeleton (loading), empty and error states**. An empty contract (no ticks) says why
  (no trades / not crawled / failed) using the quality status.

## Charts

- **Candles**: `lightweight-charts` candlestick + volume histogram; timeframe buttons labelled
  **1m / 5m / 15m / 1h** (digit first and wrapped in `<bdi>`, because an RTL paragraph reorders the
  wire token `M1` into «1M»); the URL and API keep the token (`tf=M1`, `Timeframe` enum). Data from
  `/api/instruments/{id}/candles`. Convert UTC timestamps to Tehran-local display via the
  chart's time formatter; custom price/time formatters for Persian digits.
- **Daily view**: the same chart has a «روزانه» button that plots the exchange's own daily bars from
  `/api/instruments/{id}/daily` — every traded day on or before the selected day, no tick
  rebucketing — and switches the time axis to Jalali dates. Untraded daily rows are skipped because
  they carry zero prices and would flatten the scale.
- **Candle read-out**: a line above the chart writes out the candle under the crosshair — time (or
  Jalali date in the daily view), open, high, low, close and volume — and falls back to the newest
  candle when the pointer leaves, so the space is never empty.
- **Tick view**: line/step series of price over the selected day. Show gaps honestly (do not
  connect across hours as if trades happened; a step line "last traded price" is the honest
  default).
- **Quality**: bar charts (recharts) for coverage by month/underlying.

## Theme and style

The full visual spec (tokens, type, components, motion, copy voice and the anti-AI checklist) is in
`12-design-system.md`; follow it. Summary of the theme rules:

- Light and dark themes via CSS variables, following `prefers-color-scheme` with **dark as the
  default** when unset; pure CSS so there is no flash. Navy neutrals with one teal accent. Status colors: OK green, MISMATCH
  amber, MISSING/PARSE_ERROR red, with icons/text so color is not the only signal.
- Readable tables: right-aligned (in RTL: start-aligned) text columns, tabular numerals
  (`font-variant-numeric: tabular-nums`) for numbers.

## Definition of done for a page

- Persian, RTL, no layout bugs, correct Jalali/Persian-digit formatting.
- **Responsive** at 360, 768, 1024, 1440 px; no horizontal page scroll.
- **Skeleton** for every data area (route and section level), no layout shift on load.
- Works with the seed dataset and with the real database; no slow queries in the request path.
- Empty and error states present; no console errors.
- Typecheck and lint pass; Lighthouse targets above met on the production build.

## As built (Step 7)

Implemented as specified: 6 routes (`/`, `/instruments`, `/instruments/[id]`, `/chain`, `/quality`,
`/crawl`), server components with `PriceChart`/`TickTable`/`CrawlPanel` as the only client islands,
`next/dynamic` for the chart library, self-hosted Vazirmatn, route and section skeletons, and the
dark-default theme from `12-design-system.md`. Screenshots at 360/768/1024/1440 in both themes were
reviewed against the anti-AI checklist. Four things the spec did not predict:

- **Grid min-content blowout.** A `grid` container with no base `grid-cols-*` gets an implicit
  `auto` track whose minimum is min-content, so a `min-w-[34rem]` table pushed the whole page past
  360 px and produced horizontal scroll. Fix: every responsive grid declares `grid-cols-1` before
  its `md:`/`lg:` columns (Tailwind's `grid-cols-N` is `repeat(N, minmax(0,1fr))`, which is safe).
- **Chart host gating.** `lightweight-charts` needs a measured node. The chart now attaches through
  a callback ref and both the create and the data effects wait on that flag, so resizing during
  hydration no longer produces a zero-width chart or a console error.
- **Volume overlay.** The volume histogram uses `priceScaleId: ""` (the overlay scale) with
  `scaleMargins: { top: 0.8, bottom: 0 }` and `priceLineVisible`/`lastValueVisible` off, so it never
  claims a second axis. The candlestick series keeps a real price format
  (`precision: 0, minMove: 1`) — tman prices are integers.
- **Persian digits in technical strings.** The crawler reports ASCII clock ranges and the rate
  formatter returns `"0.5"`, which reads as a Latin digit inside RTL copy. `faDigits()` maps every
  digit to Persian, and the spans that stay visually LTR (`۱۹:۰۰-۲۲:۰۰`, `۱۰:۳۰` on the canvas) are
  wrapped in `dir="ltr"`. A caption inside the LTR chart box needs its own `dir="rtl"` or the word
  order reverses.

The small mark at the bottom-left of the chart is TradingView's own attribution logo, not data.
Keep it — the lightweight-charts license asks for attribution.

- **`force-dynamic`, not ISR.** The first `docker compose up --build` failed inside `npm run build`:
  pages with `export const revalidate = 300` are prerendered at build time, and an image build has no
  database. The host build had been hiding this because `localhost:5432` is always up here. The five
  data pages now render per request; `/crawl` remains static because it fetches client-side.
- **The queue form previews before it writes.** `EnqueueForm` (inside the `CrawlPanel` island) posts the
  range without `confirm`, renders the per-kind counts, the ETA and the queue length, and only then offers
  **افزودن به صف**. The result box is `role="status" aria-live="polite"` and the error line is
  `role="alert"`, so the state is announced rather than silently replaced.
- **Small ranges have no hour to show.** `crawlEta` rounds to one decimal, so anything under ~18 minutes
  reports `0` hours and the panel would have read «۰ ساعت». Below one hour the form says
  «کمتر از یک ساعت» instead, and a preview labels the queue count «اکنون در صف» because nothing was
  written yet — «پس از افزودن» only appears after a confirmed write.
- **Server validation messages are Persian on this one endpoint.** The form prints `details[0]`
  verbatim, so `enqueueBody` answers with «تا تاریخ نباید پیش از از تاریخ باشد»; other schemas keep their
  English developer messages, and the form ignores `error` entirely so a 403 can never leak Latin text.
- **Quality notes are translated when read, not when written.** `QualityReport.notes` keeps the
  cleaner's English sentences, because the same column feeds the crawler CLI and the Markdown gap
  export. `src/lib/qualityNoteFa.ts` matches each known template and returns the Persian sentence from
  `fa.quality.noteTemplates`, with the count interpolated through `formatNumber` so it lands after the
  word it counts — a leading ASCII digit in an RTL paragraph gets reordered into «2 معامله» otherwise.
  The contract page puts the result in a `<bdi>`. A note that matches no template is a raw parser or
  HTTP exception message and stays exactly as stored: inventing a translation would hide why the day
  failed.

- **Two bidi traps inside a machine token.** `` `ts`/`seq` `` renders as two directional isolates with
  a bare `/` between them, and the RTL engine claims that neutral separator and reorders it — so
  `mergeSlashRuns` folds an unwrapped slash into the chip and the token becomes one isolate. The same
  paragraph then let `YYYY-MM-DD` break mid-token at 768 px, because a hyphen is a legal break
  opportunity; `InlineCode` is `whitespace-nowrap` now and the URL chip in the try-it panel scrolls
  instead of wrapping. Both rules are unit-tested (`markdown.test.ts`).

Lighthouse 12 (production standalone build, `/` and `/instruments/533`): desktop 100/100, LCP
0.54–0.60 s, CLS 0–0.012; mobile 96/95 with LCP 2.78–2.92 s. Mobile LCP is the only target missed;
it is webfont repaint on the emulated slow profile, and the numbers with first-load JS sizes are in
`measurements.md`.
