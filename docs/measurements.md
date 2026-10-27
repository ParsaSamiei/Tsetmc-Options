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

## Capacity extrapolation for one Jalali year

Based on the measured numbers above, with the caveats under the table.

| Quantity                           | Estimate                                                 |
| ---------------------------------- | -------------------------------------------------------- |
| Tick requests for 1404             | about 226,000 (905 contracts x roughly 250 trading days) |
| Running time at 128.7 requests/min | about 29 hours                                           |
| Raw storage, gzipped               | about 146 MB                                             |
| Raw storage, uncompressed          | about 2.3 GB                                             |

Caveats: the 12 measured files are all from one underlying, and quiet contracts compress to a few
hundred bytes while active ones reach almost 2 KB. Expired contracts trade on fewer days, so the
day count per contract is an upper bound. Nothing here has been measured across a full year yet.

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

Lighthouse 12, production `next start` standalone server, real data:

| Page               | Form factor | Performance | FCP    | LCP      | CLS    | TBT   |
| ------------------ | ----------- | ----------- | ------ | -------- | ------ | ----- |
| `/`                | desktop     | 100         | 205 ms | 538 ms   | 0      | 0 ms  |
| `/instruments/533` | desktop     | 100         | 248 ms | 603 ms   | 0.012  | 0 ms  |
| `/`                | mobile      | 96          | 761 ms | 2,780 ms | 0      | 2 ms  |
| `/instruments/533` | mobile      | 95          | 912 ms | 2,921 ms | 0.0005 | 35 ms |

The desktop numbers meet the docs/08 targets (LCP under 2.5 s, CLS under 0.1, score 90 or better).
Mobile misses only on LCP, and the largest contentful element on both pages is a plain text
paragraph: under simulated 4G the page paints, then repaints when the Vazirmatn webfont arrives.
INP is not produced by lab runs; the interactive surfaces here are one fetch per control, so the
measured total blocking time (0 to 35 ms) is the closest available signal.
