# Measurements

Numbers measured on this project, not estimated. They feed the course report (docs/11, Step 11).
Relative dates are avoided: every entry says when it was taken.

## Live crawl slice (2026-10-27)

Authorized by the human as one small polite slice, about 20 requests, not a full crawl.

| Item                                   | Value                                                  |
| -------------------------------------- | ------------------------------------------------------ |
| Start (Tehran wall clock)              | 20:15, outside the 09:00–12:30 market blackout         |
| Requests                               | 20 total: 8 daily history + 12 tick files              |
| Outcomes                               | 12/12 tick jobs `DONE`, HTTP 200, no retries, no block |
| Request rate                           | 128.7 requests per minute (about 2.1 per second)       |
| Delay setting                          | `REQUEST_DELAY_MS=500`, the documented floor           |
| Bytes per tick response (uncompressed) | 10,255 average, from the crawler log                   |
| Bytes per tick file on disk (gzip)     | 647 average over 12 files, range 312 to 1,809          |
| Bytes per daily-history file (gzip)    | 1,803 average over 8 files                             |
| Contracts covered                      | 6 option contracts of one underlying (ضفزر)            |
| Days covered                           | 2026-10-14 and 2026-10-17                              |

Disclosure: `CRAWL_SCHEDULE` in `.env` is `22:00-07:00,13:00-18:00`, which did not cover 20:15.
The tick run used a one-off `CRAWL_SCHEDULE=19:00-23:00` for that command only. The committed
schedule is unchanged, and the market-hours guard was never bypassed.

## Cleaning and derived data (same day)

| Item                            | Value                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| Ticks written                   | 626                                                                                           |
| Ticks rejected                  | 1, reason `duplicate`                                                                         |
| Quality rows with raw files     | 12 days `OK`                                                                                  |
| Quality rows without raw files  | 233 `MISSING_RAW` (planned days never crawled)                                                |
| Candles built                   | 721 total: M1 354, M5 207, M15 117, H1 43                                                     |
| Database totals after the slice | 905 instruments, 46 underlyings, 44 daily-bar dates, 626 ticks, 721 candles, 245 quality rows |

The quality checks all report false on this slice: coverage is far below 98 percent because only
two days of six contracts exist. That is the honest state, not a bug in the checks.

## Ten-day backfill for every listed contract (2026-10-28)

The window is the ten newest traded days, 2026-10-14 to 2026-10-27. The site had no 2026-10-28
session yet when the crawl started (a freshly refreshed daily history still ended at `20261027`),
so there was nothing to fetch for today.

| Item                              | Value                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| Trading days requested            | 10: 10-14, 10-17, 10-18, 10-19, 10-20, 10-21, 10-24, 10-25, 10-26, 10-27             |
| Wall clock                        | 15:07 to 16:31 Tehran, inside the committed `13:00-18:00` window; no guard bypassed  |
| Jobs finished                     | 7,402: 5,843 ticks, 1,365 daily history, 186 instrument info, 8 discover             |
| Outcomes                          | 0 failed, 0 blocked, 0 left in the queue at the end                                  |
| Measured crawl runs               | 42.3 minutes for 5,772 jobs; 24.4 minutes for 2,686 jobs after the fixes below       |
| Request rate, second run          | 110.3 jobs per minute, against the 120 per minute that `REQUEST_DELAY_MS=500` allows |
| Contract-days with a tick file    | 5,855, one per contract and traded day                                               |
| Tick rows read back               | 505 per file on average over the ten days                                            |
| Raw bytes recorded                | 578 MB uncompressed in `RawFile.bytes`; 20.9 MB gzipped on disk, 3,576 bytes a file  |
| Instruments without an underlying | 471 of 1,365                                                                         |

Coverage per day: expected is every contract whose daily bar shows a trade, raw is a tick file on
disk, cleaned is a file the cleaner read. All ten days are exact, and `/crawl` shows each as «کامل».

| Day        | Expected | Raw | Cleaned |
| ---------- | -------- | --- | ------- |
| 2026-10-14 | 659      | 659 | 659     |
| 2026-10-17 | 629      | 629 | 629     |
| 2026-10-18 | 644      | 644 | 644     |
| 2026-10-19 | 582      | 582 | 582     |
| 2026-10-20 | 583      | 583 | 583     |
| 2026-10-21 | 543      | 543 | 543     |
| 2026-10-24 | 476      | 476 | 476     |
| 2026-10-25 | 571      | 571 | 571     |
| 2026-10-26 | 591      | 591 | 591     |
| 2026-10-27 | 577      | 577 | 577     |

`MISMATCH` was 190 rows when that crawl ended. 147 were tick files that came back as
`{"tradeHistory":[]}` although the daily list for the same contract reported trades (139 of them on
2026-10-24, the rest on 2026-10-11); the other 43 had ticks but disagreed on the count. Both causes
are fixed:

- **The site's daily `tradeCount` does not include canceled trades.** On the 43 non-empty rows,
  `rows − canceled == dailyTradeCount` on 42. The cleaner now drops `canceled != 0` rows and counts
  them as `rejected.canceled` (704 rows over the whole corpus), so `Tick` is on the same basis as
  the number it is compared with. The one outlier (2026-10-12, 1 tick against a daily 0) disappeared
  when the daily history was refreshed.
- **An empty file is not a final answer when the daily bar says the contract traded.** A live request
  for a 2026-10-24 contract whose stored raw was 39 bytes returned its full `tradeHistory`
  (nTran 46497…). The crawl now re-queues such contract-days (at most three attempts, `retry` in the
  finish JSON) and `tickFileIsUsable` no longer resumes on an empty file the daily bar contradicts.
  Re-fetching the 147 and re-cleaning all 7,406 usable files left **10** `MISMATCH` rows, all on
  2026-10-11, which is outside the ten-day window: 8 the site answers 502/500 for, and 2 that count
  one more trade than the daily list (ضمخا9021 15 vs 14, طهرم9029 6 vs 5). They stay flagged.

The ten-day window itself is fully `OK`: bars, raw files and cleaned days match on all ten days
(5,855 contract-days).

After the repair and a full re-clean and candle rebuild (896 MB total measured with
`pg_total_relation_size`):

| Table         | Rows      | Size   |
| ------------- | --------- | ------ |
| Tick          | 4,077,862 | 753 MB |
| Candle        | 531,285   | 110 MB |
| DailyBar      | 84,011    | 10 MB  |
| QualityReport | 44,643    | 8.5 MB |
| CrawlJob      | 10,547    | 3.1 MB |
| RawFile       | 9,366     | 2.6 MB |
| Instrument    | 1,377     | 504 kB |

Three bugs were found, all invisible from the code and visible from the numbers:

- A daily-history job reused its stored raw file instead of asking the site: 1,365 "refreshes"
  finished in 10 to 30 ms each with no HTTP request, and the contract data stayed at the day it was
  first fetched while the job reported `DONE`. An online daily job now always fetches.
- The tick plan was taken once, before the history that proves which contracts traded had landed:
  4,618 tick jobs queued against 5,391 proven contract-days. `crawl` now finishes the fetched days,
  re-plans and drains again (up to four passes) until a pass adds nothing.
- A re-queued tick day whose stored raw was empty was "finished" in 0–4 ms because the resume check
  trusted it, so the retry never reached the network. `tickFileIsUsable` now treats an empty file as
  usable only when the daily bar agrees there were no trades.

The table below is the state at the end of that first crawl, kept for comparison with the repaired
one above:

| Table         | Rows      | Size   |
| ------------- | --------- | ------ |
| Tick          | 2,957,105 | 530 MB |
| Candle        | 402,870   | 81 MB  |
| DailyBar      | 83,200    | 9.8 MB |
| QualityReport | 12,958    | 5.0 MB |
| CrawlJob      | 8,605     | 2.5 MB |
| RawFile       | 7,702     | 2.1 MB |
| Instrument    | 1,365     | 484 kB |

## Rate-ceiling experiment (2026-11-12)

Authorized by the owner (chat, 2026-11-12) to raise the original ~2 req/s cap, with a hard ceiling
of 8 req/s for the test. Sequential GETs of known-good tick URLs from the crawler log, crawler
headers, outside the Tehran market window, both workers paused. Block classification identical to
`src/lib/guards.ts`; retryable errors got one retry after 1 s. 678 HTTP attempts total.

| Level                     | Requests | Blocks | Retryable (all recovered) | Achieved | Latency p50 |
| ------------------------- | -------- | ------ | ------------------------- | -------- | ----------- |
| 2 req/s baseline          | 20       | 0      | 1 timeout                 | 2.0/s    | 44 ms       |
| 3 req/s                   | 30       | 0      | 2 timeouts                | 3.0/s    | 34 ms       |
| 4 req/s                   | 30       | 0      | 0                         | 4.0/s    | 36 ms       |
| 5 req/s                   | 30       | 0      | 2 timeouts + 1×500        | 5.1/s    | 67 ms       |
| 6 req/s                   | 30       | 0      | 0                         | 6.0/s    | 37 ms       |
| 8 req/s                   | 30       | 0      | 0                         | 7.9/s    | 26 ms       |
| 8 req/s sustained (~60 s) | 480      | 0      | 11 timeouts (2.2%)        | 7.9/s    | 27 ms       |
| 2 req/s re-check          | 10       | 0      | 1 timeout                 | 2.0/s    | 27 ms       |

Result: **zero 403/429/captcha at every level up to 8 req/s**, including a 60-second sustained run.
Latency did not rise with rate, and the sustained-8 req/s timeout rate (2.2%) was below the 2 req/s
baseline — the stalls are random server flakes, not rate limiting. The true ceiling may be higher
but was not tested (owner cap). Decision: default `REQUEST_DELAY_MS=167` (6 req/s, one step of
margin below the tested ceiling), env floor 125 ms (8 req/s). Raw bodies kept in
`/tmp/tsetmc-rate-probe/` (diagnostic only). Full write-up in `api-findings.md` "Rate limiting".

## Capacity extrapolation for one Jalali year

The first column was computed from the 20-request slice of 2026-10-27; the second replaces it with
the 5,855 files of the ten-day backfill. The revised numbers are the ones to quote.

| Quantity                              | First estimate, 20 requests               | Revised, 5,855 files                          |
| ------------------------------------- | ----------------------------------------- | --------------------------------------------- |
| Tick requests for 1404                | about 226,000 (905 contracts × ~250 days) | about 341,000 (1,365 contracts × ~250 days)   |
| Running time at 360 req/min (6 req/s) | about 10.5 hours                          | about 16 hours (was ~47 h at the old 2 req/s) |
| Raw storage, gzipped                  | about 146 MB                              | about 1.2 GB                                  |
| Raw storage, uncompressed             | about 2.3 GB                              | about 34 GB                                   |
| Tick rows in Postgres                 | not measured                              | about 74 million, about 14 GB                 |

Caveats: the tick average is 3,576 bytes gzipped and 98,746 bytes uncompressed per contract-day,
but it mixes 19-byte files for contract-days the site answers with an empty `tradeHistory` and busy
files well above 100 KB, so a quiet or an active month shifts it. Expired contracts trade on fewer
days, so 250 days per contract is an upper bound and this is the highest the year can cost. The
1,365 contracts include 471 with no underlying link, which the registry work will reclassify. The
tick-row projection uses the measured 296,000 ticks per trading day and 188 bytes per row with
indexes; nothing here has been measured across a full year yet.

## Seed dataset (2026-10-27)

`fixtures/seed/` is exported from the real database with `npm run seed:export` and loaded with
`npm run seed`. It is 380 KB of JSON.

| Table           | Rows |
| --------------- | ---- |
| Underlyings     | 1    |
| Instruments     | 6    |
| Daily bars      | 256  |
| Ticks           | 626  |
| Candles         | 721  |
| Quality reports | 183  |

Loading twice is a no-op: the second run reports 0 new ticks and 0 new candles.

## Frontend (2026-10-27, production build against the crawled database)

First-load JS shared by every route: 102 kB.

| Route               | Page bundle | First-load JS |
| ------------------- | ----------- | ------------- |
| `/`                 | 168 B       | 102 kB        |
| `/instruments`      | 168 B       | 106 kB        |
| `/instruments/[id]` | 3.02 kB     | 113 kB        |
| `/quality`          | 168 B       | 106 kB        |
| `/chain`            | 176 B       | 102 kB        |
| `/crawl`            | 2.58 kB     | 109 kB        |

Lighthouse 12, production standalone server (`node .next/standalone/server.js`, not `next start`),
real data, re-measured after the pages moved to per-request rendering:

| Page               | Form factor | Performance | FCP    | LCP      | CLS    | TBT   |
| ------------------ | ----------- | ----------- | ------ | -------- | ------ | ----- |
| `/`                | desktop     | 100         | 213 ms | 558 ms   | 0.011  | 0 ms  |
| `/instruments/533` | desktop     | 100         | 255 ms | 618 ms   | 0.012  | 0 ms  |
| `/`                | mobile      | 96          | 755 ms | 2,778 ms | 0      | 3 ms  |
| `/instruments/533` | mobile      | 95          | 910 ms | 2,927 ms | 0.0005 | 13 ms |

With `export const revalidate = 300` (prerendered at build) the same four runs gave LCP 538 / 603 /
2,780 / 2,921 ms and the same scores, so rendering per request costs about 20 ms on the two desktop
pages and nothing measurable on mobile. That cost bought the Docker image build a way to succeed
without a database (see `10-local-setup-mac-docker.md`), and the first-load JS table above is
unchanged by the switch.

The desktop numbers meet the docs/08 targets (LCP under 2.5 s, CLS under 0.1, score 90 or better).
Mobile misses only on LCP, and the largest contentful element on both pages is a plain text
paragraph: under simulated 4G the page paints, then repaints when the Vazirmatn webfont arrives.
INP is not produced by lab runs; the interactive surfaces here are one fetch per control, so the
measured total blocking time (0 to 35 ms) is the closest available signal.

## Clean-clone reproducibility check (2026-10-27)

Run in an isolated Compose project with its own empty volume and remapped host ports, so the crawl
database was never reachable from it. Full procedure and results are in
`10-local-setup-mac-docker.md`.

| Measurement                          | Value                                                                               |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| Image build (`db`, `migrate`, `web`) | succeeds; migrations applied to the empty volume                                    |
| Seed inside Docker                   | 1 underlying, 6 contracts, 256 daily bars, 626 ticks, 721 candles, 183 quality rows |
| Page render time, seeded data        | 0.011–0.115 s for `/`, `/instruments`, `/quality`, `/chain`, `/crawl`               |
| Free disk during the build           | 14 GB → 9.4 GB (build cache ~4.9 GB), back to 13 GB after `docker builder prune -f` |
| First attempt                        | failed: build-time prerender needed a database — fixed with `force-dynamic`         |

## Aban + Azar repair attempt (2026-11-27)

Range: 1405/08/01–1405/09/30 (2026-10-23–2026-11-25), 247 contract-days that were `MISMATCH` or
`MISSING_RAW` after the 26 November crawls. `scripts/repairQuality.ts` gained `--from`/`--to` so a
repair can be scoped to one range instead of the whole database; it asks each broken day once,
stores the raw only when the answer is better, and re-cleans that day.

| Item                               | Value                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Targets                            | 247 contract-days in the range                                                                                     |
| Improved to `OK`                   | 26 (10-28: 1, 11-16: 2, 11-17: 6, 11-18: 13, 11-21: 4)                                                             |
| Stopped by the 20-non-answer guard | twice, on 2026-11-21 and again on 2026-11-22                                                                       |
| Second pass (11-22 → 11-25)        | 0 improved, 20 non-answers; stopped                                                                                |
| Remaining non-OK in the range      | 221 contract-days (11-14: 2, 11-15: 3, 11-16: 7, 11-17: 4, 11-21: 26, 11-22: 22, 11-23: 22, 11-24: 31, 11-25: 104) |

The upstream API was down during the second pass: known-good tick URLs timed out while
`main.tsetmc.com` still returned HTTP 200, and the repair log is dominated by nginx 502 pages.
No 403/429/captcha was seen and the circuit breaker did not trip — this is a server outage, not a
block. Per docs/00 rule 3 the fetches were stopped, not retried aggressively. Candles were rebuilt
for the range and the quality exports were refreshed afterwards. The remaining days need another
pass when the site answers again; the repair script is idempotent and safe to rerun.
