# Cleaning, Validation, Quality Report, Candles

The cleaner reads raw gzip files and **never touches the network**. It is deterministic and
re-runnable: running it twice gives the same database content.

## Parsing

For each raw tick file (`data/raw/ticks/{insCode}/{yyyymmdd}.json.gz`):

1. Decompress, parse JSON, read the list under `tradeHistory` (verify key in Step 1).
2. Map each row to `{ price: pTran, volume: qTitTran, hhmmss: hEven, tranNo? }` using only fields
   verified in `docs/api-findings.md`.
3. **Sort ascending** by time. The API returns newest first; for trades in the same second, keep the
   **reverse of API order** (or `tranNo` if verified as a reliable sequence) and assign `seq` 0,1,2…
4. Convert time (below), validate (below), write `Tick` rows, write one `QualityReport` row.

## Time conversion

- `dEven` = Gregorian `yyyymmdd` (integer); `hEven` = integer HHMMSS, **left-pad to 6 digits**:
  `90005` → `090005`.
- Local time is **Asia/Tehran, UTC+3:30, no DST** (Iran abolished DST in 2022; do not use a DST-aware
  rule for these dates unless a test shows otherwise).
- `ts_utc = local − 3h30m`. Example from the course: `2023-05-24 09:00:05` Tehran → `05:30:05Z`.
- Put the conversion in `src/lib/time.ts` with unit tests including: the course example, a time
  before 10:00 (unpadded hour), midnight edge, and end of session.
- Display in the UI as Jalali + Tehran time; store and serve UTC/ISO.

## Validation rules (per tick)

A tick is **rejected and counted** (not silently dropped) if:

- price ≤ 0 or not an integer, or volume ≤ 0 or beyond `Int` range;
- `hEven` is not a valid time (hour > 23, minute/second > 59);
- timestamp falls outside the plausible trading session. The real session bounds are **UNKNOWN until
  verified from data** (the course mentions 09:00–12:30 for market hours; options may differ). Make
  the bounds config, default permissive, and **report** out-of-session counts instead of assuming;
- it duplicates an earlier tick exactly (same time, price, volume **and** `tranNo` when available).
  If `tranNo` is absent, do **not** deduplicate by (time, price, volume) because genuine repeated
  trades exist; count them and report "possible duplicates" only.

- `canceled ≠ 0`: the trade was canceled and is **dropped** (counted as `rejected.canceled`). The
  site's daily `zTotTran`/`tradeCount` excludes canceled trades, so a series that keeps them can never
  match: measured on the 10-day backfill, `rows − canceled == dailyTradeCount` on 42 of 43 non-empty
  `MISMATCH` days. Anything suspicious but not clearly invalid (e.g. a price jump like 98 → 12 in the
  course sample) is **kept and flagged in the report**, not altered.

## Quality report

Per (instrument, day) → `QualityReport` row:

- `ticksParsed`, `ticksRejected`, `dailyTradeCount` (from `DailyBar`), `matchRatio`
  = `min(ticks, daily) / max(ticks, daily)` (1.0 when both are equal; define 1.0 when both 0).
- `status`: `OK` if `matchRatio ≥ 0.98`, `MISMATCH` otherwise, `MISSING_RAW` if the daily row says
  trades happened but no raw file exists, `NO_DAILY` if raw exists but no daily row, `PARSE_ERROR`
  if parsing/shape failed.
- Whether the daily `tradeCount` really equals the tick count is **an assumption to verify in Step
  1/4** (it may count differently, e.g. cancelled trades or aggregation). **Verified 2026-10-28:** it
  excludes canceled trades and equals the cleaned tick count exactly once those are dropped; the
  remaining 1 of 43 non-empty mismatch rows is an upstream inconsistency (daily says 0 trades while
  the file holds one uncanceled trade on 2026-10-12).

Aggregate metrics (CLI `quality`, and the `/quality` web page):

| Metric             | Definition                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Day coverage       | trading days (daily `tradeCount > 0`) that have a raw tick file                                                            |
| Year coverage      | per Jalali **trade** year: contract-days with a 200 raw tick file / all contract-days the daily file says traded that year |
| Pass check         | all 25 underlyings represented; 1404 coverage                                                                              |
| Target check       | 1402–1403 expired contracts covered; ≥98% of trading days have ticks                                                       |
| Excellent check    | ≥98% of days with `matchRatio ≥ 0.98`                                                                                      |
| Gap list           | worst contracts/days, by status, with counts                                                                               |
| Rejected tick rate | rejected / (parsed + rejected), overall and per reason                                                                     |

**Honest reporting wins points.** Include a plain-language "known gaps" section in the output and in
the course report: what is missing, why (site returned nothing, errors, mismatch), and how many.

Export a CSV/markdown summary to `data/exports/` for the report.

## As built (Step 5)

`npm run crawler -- clean [--from --to --insCode --limit] [--dry-run]` takes every `TICKS` raw file
whose `(insCode, date)` has an `Instrument` row and, per contract-day, runs **one transaction**:
delete that day's `Tick` rows → `COPY` the cleaned rows → upsert the `QualityReport` row. Re-running
the cleaner is the normal way to change a validation rule; `--dry-run` reports what it would write.

- `Tick.seq` is the 0-based position **inside the same Tehran second**, in ascending `nTran` order
  (a row without `nTran` keeps its reverse-of-API position rather than a guess). With `ts` it forms
  the primary key, so two trades in one second stay distinct and ordered.
- **Tick counts come from the quality report.** Because the transaction above writes the day's
  ticks and its `ticksParsed` together, `QualityReport.ticksParsed` is exactly the number of stored
  `Tick` rows for that contract-day (verified against `count(*)` on the full table). Every read path
  that needs a _count_ or a _list of days with ticks_ — instrument list/detail, day pickers, the
  quality summary, the underlying lists — therefore aggregates `QualityReport` (hundreds of
  thousands of rows) instead of scanning `Tick` (tens of millions). Only actual tick _content_
  (tick pages, charts, chain prices, last price) reads `Tick`, through its primary key.
- `QualityReport.notes` holds a JSON object `{"notes": string[], "rejected": {reason: count}}`
  written by `encodeQualityNotes()`. Readers must also accept a plain sentence, because `MISSING_RAW`
  rows are written from SQL. Storing the per-reason counts is what lets `quality` report the
  breakdown the course asks for without re-reading the raw files.
  The sentences themselves stay English in the column — the CLI and the exports read it too — and the
  web page translates the known templates at render time (`src/lib/qualityNoteFa.ts`, `08`).
- A raw body that will not parse keeps its file (raw is sacred) and is reported `PARSE_ERROR`; a day
  with ticks but no `DailyBar` row is `NO_DAILY`, never an assumed match.
- A day with raw tick files but no `QualityReport` rows is _dirty_: a worker stopped between its last
  fetch and the drain leaves exactly that. The worker finds those days at startup and in every drain
  pass (`05`), so the gap closes without re-crawling; `npm run crawler -- clean --from … --to …` is
  still the manual path.
- `npm run crawler -- quality` prints the aggregate that the `/quality` page shows and writes
  `quality-summary.md` + `quality-gaps.csv` into `EXPORT_DIR` (`data/exports/`, gitignored).
  `--from` / `--to` (Gregorian `YYYY-MM-DD`, from inclusive and to exclusive) scope **every**
  number in the run — tick totals, status counts, day/year coverage, underlyings, the expired
  contract check and the gap list. The web page keeps asking for all history by default, so a
  date-scoped CLI export never changes what `/quality` shows. The cache key includes the scope.
  The full-dataset run for 1403 onward is `--from 2024-03-20` (1403-01-01); its 1402-and-earlier
  trades are deliberately outside that report.

## Unified sequence (Excellent level)

### Working definitions (confirm with the TA)

See `01-project-overview.md`: clean ticks = `Tick`; **chain** = per strike, the last traded Call and
Put premium as of time T for one underlying and expiry; **stream** = merged time-ordered ticks across
all contracts of an underlying for one day; candles as below. All of these are **queries over
`Tick`**, not extra stored copies, to protect the disk budget.

### Candles

Precompute into `Candle` for `M1`, `M5`, `M15`, `H1` from `Tick`, per instrument. Bucket in **Tehran
local time** boundaries (so an hourly candle starts at 10:00 Tehran, not 10:00 UTC), stored as UTC.
Candles only exist for buckets that had trades (illiquid options are sparse; do not invent empty
candles in the table, let the UI decide whether to draw gaps).

Sketch (Postgres): `date_bin('5 minutes', ts, TIMESTAMPTZ '2000-01-01 00:00:00+03:30')` for bucket
alignment, `first(price ORDER BY ts, seq)` / `last(...)` via `array_agg` or window functions, `max`,
`min`, `sum(volume)`, `count(*)`.

As built (`npm run crawler -- candles [--tf M5] [--from --to --insCode] [--dry-run]`): the `+03:30`
origin is what makes an hourly bucket open at 10:00 Tehran (06:30 UTC); `open`/`close` come from
`DISTINCT ON (... ORDER BY ts, seq)` so the same-second `seq` decides, and the range is deleted
before the insert so a re-clean cannot leave a stale candle behind. With no `--tf` it builds all four
timeframes. Candles are derived data: dropping them and rebuilding is always safe.

### Last known premium

"Latest traded price of a contract as of time T" is the answer to the course's question "no trades
between 10:06 and 10:40: what was the price?". Provide it as a query/endpoint, not a stored series:

```sql
SELECT price, ts
FROM "Tick"
WHERE "instrumentId" = $1 AND ts <= $2
ORDER BY ts DESC, seq DESC
LIMIT 1;
```

The PK `(instrumentId, ts, seq)` makes this an index lookup. Document clearly that this is the
**last traded** price, not a bid/ask or fair value.

### Chain and stream queries

```sql
-- chain: last premium per contract of one underlying + expiry as of $3
SELECT i.id, i."optionType", i.strike, lt.price, lt.ts
FROM "Instrument" i
LEFT JOIN LATERAL (
  SELECT price, ts FROM "Tick"
  WHERE "instrumentId" = i.id AND ts <= $3
  ORDER BY ts DESC, seq DESC LIMIT 1
) lt ON true
WHERE i."underlyingId" = $1 AND i.expiry = $2
ORDER BY i.strike, i."optionType";

-- stream: merged ticks of one underlying for one day, cursor on (ts, instrumentId, seq)
SELECT t."instrumentId", t.ts, t.seq, t.price, t.volume
FROM "Tick" t JOIN "Instrument" i ON i.id = t."instrumentId"
WHERE i."underlyingId" = $1 AND t.ts >= $2 AND t.ts < $3
ORDER BY t.ts, t."instrumentId", t.seq
LIMIT $4;
```

`LEFT JOIN LATERAL` keeps contracts that had no trade yet (price null). The stream query merges many
per-contract index ranges; **measure it** on real data and only then decide whether it needs help
(no extra index without checking the disk cost). Always cap page size.

### Underlying price at each option trade (out of scope)

Underlying stock ticks are not crawled (owner decision: options only), so this is not delivered in
Phase 1. Mention it as a possible extension in the report.

## Candidate normalizations mentioned in the course (do not invent)

The slides mention "normalizing/adjusting instrument history" and "price steps between order prices".
These are Phase 2 context. **Do not implement adjustments in Phase 1** unless Step 1 shows the data
requires it; if you notice something relevant, record it in `docs/api-findings.md`.

## Testing

- Unit tests: time conversion, ordering within a second, each validation rule, match ratio and
  status assignment, candle bucket alignment.
- Golden-file test: a small raw fixture → expected ticks and quality row.
- Real slice test: clean ~50 real files, print rejected counts and mismatch examples for review.
