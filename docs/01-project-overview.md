# Project Overview

Source: the course kickoff presentation (Persian, "Trading Algorithms Course Project — from TSETMC
tick data to AI research and development", kickoff Friday 24 Mehr 1405). This doc restates the parts
that matter for Phase 1 so the AI does not depend on the PDF.

## Course project at a glance

- Normally 1–5 students per group with one TA mentor. **This student works alone.**
- 11 weeks, 5 two-week sprints. Phase 1 = weeks 1–4, Phase 2 = weeks 5–10, week 11 = defense.
- **Phase 1** (this repo's scope): build the option-market **tick data platform**: find contract
  codes, crawl, clean, backend, frontend, Docker.
- **Phase 2** (later): AI research on the platform's data. Not part of this work.

## Key dates (Jalali, with Gregorian)

| Date                       | Event                                     |
| -------------------------- | ----------------------------------------- |
| 24 Mehr 1405 (Oct 16 2026) | Kickoff session                           |
| 25 Mehr (Oct 17)           | Groups announced, Sprint 1 starts         |
| **6 Aban (Oct 28)**        | **Sprint 1 review**                       |
| **20 Aban (Nov 11)**       | **Phase 1 presentations**                 |
| 2 Dey (Dec 23)             | Sprint 5 review                           |
| 6–8 Dey (Dec 27–29)        | Final presentation and individual defense |

Sprint-1 review falls on Thursday/Friday of that week (7–8 Aban); treat 6 Aban as the target for a
demo. Only Phase 1 dates matter for this repo.

## What is being collected (domain primer)

An **option** is a contract giving the right (not the obligation) to buy (**Call**) or sell
(**Put**) an underlying stock at a fixed price (**strike**) on or before a date (**expiry**).
Worked example from the course: stock "الف" trades at 10,000 rials; one contract covers 1,000
shares. A Call with strike 10,000 and premium 500 rials/share costs 500,000 rials; a Put with
strike 10,000 and premium 400 costs 400,000.

| Term              | Meaning                                                                 |
| ----------------- | ----------------------------------------------------------------------- |
| Strike            | agreed buy/sell price in the contract                                   |
| Premium (پریمیوم) | the option's own price per share; **this is the price in our data**     |
| Expiry (سررسید)   | contract end date                                                       |
| European          | exercisable only on the expiry day (Iranian options are European)       |
| ITM / ATM / OTM   | in / at / out of the money (relative to strike vs underlying price)     |
| Underlying        | the stock/ETF the option is written on; there are **25** in this market |
| insCode           | TSETMC's numeric/string identifier for any instrument (stock or option) |
| Tick data         | each individual trade: exact time, price, volume                        |
| Daily data        | one row per instrument per day: close, first, last, volume, trade count |
| Seller of option  | receives premium, takes the obligation, posts collateral (وجه تضمین)    |

Why tick data: it lets us build 1–15 min and hourly candles, find the underlying's price right
before any option trade, compute intraday implied-volatility smiles later, and backtest more
realistically.

**Scope decision: only option ticks are crawled.** Tick data of the 25 underlying stocks is out of
scope for Phase 1, so "underlying price at each option trade" is not delivered (a possible later
extension; mention it in the report).

## Data domain

- **25** underlying assets in the options market.
- **1,584** active contracts in the first report; with expired contracts, many more.
- Coverage target: all contracts, active and expired, **from 1402 to today**.
- Per contract: instrument registry row + daily history + tick data for each trading day.
- Expected scale (course estimate): hundreds of thousands of requests, tens to hundreds of millions
  of tick rows. **This is why disk and crawl design matter on a laptop.**

## Phase 1 pipeline

1. **Discovery**: find all insCodes (especially expired contracts).
2. **Crawl**: fetch hundreds of thousands of responses at a polite rate, resumable.
3. **Raw storage**: one file per instrument per day, unchanged.
4. **Cleaning**: parse, validate, produce a data-quality report.
5. **Unified sequence**: clean ticks, continuous series, candles.
6. **Web app**: API + UI + Docker.

Every stage is tested on a small fixture first, then run on the full data.

## Acceptance levels (data coverage)

| Level         | Requirement                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| **Pass**      | all 25 underlyings and discovered contracts; option ticks **from 1404**, or the earliest feasible date        |
| **Target**    | expired contracts of **1402 and 1403** too; **at least 98%** of trading days have ticks                       |
| **Excellent** | tick count matches the daily row's trade count on **at least 98%** of days, plus unified/continuous sequences |

**Chosen goal for this project: Excellent.** Because it is a solo project with a hard deadline,
work in **stage gates**: Pass first (1404), then extend backwards to Target (1403, 1402), then close
the Excellent requirements (match with daily trade counts, unified sequences). Never start with the
hard version. If a gate becomes unreachable, downgrade the goal **deliberately and early** (decision
date in `11-roadmap.md`), not by accident at the end.

### Open question: what "unified sequence" means

The slides list four items under "unified sequence": clean tick, **chain**, **stream**, candle. They
do not define them precisely. Working definitions used in these docs (**confirm with the TA**):

- **Clean ticks**: the `Tick` table.
- **Chain**: the option chain at time T for one underlying and expiry: per strike, the last traded
  premium of the Call and of the Put as of T.
- **Stream**: one time-ordered merged sequence of ticks across all contracts of an underlying for a
  day, replayable with a cursor.
- **Candles**: 1, 5, 15 minute and hourly.

Also unverified: that the daily row's trade count equals the number of ticks (the basis of the
"match on 98% of days" check). Step 1/4 must test this on real data and the report must say what was
found.

## Deliverables

1. Dockerized web platform
2. (Phase 2 research module, later)
3. 6–8 page report
4. Reproducible repository
5. Presentation and individual defense

## Grading (for context)

- Phase 1: 5 points: registry, crawler, data quality, backend, frontend, Docker.
- Phase 2: 5 points.
- Process and individual: 2 points (GitHub and Trello evidence 0.75; oral defense 1.25).
- Honest reporting of data gaps **earns** points; hiding them does not.

## Rules from the course that affect the code

- AI tools are allowed **if declared in the README** and the student can explain everything. Expect
  random "explain this code" questions and a live change during the defense.
- Reasonable request rate, no circumventing limits; heavy crawling outside 09:00–12:30; when blocked,
  stop and inform the mentor.
- Definition of done (course): code merged with PR and review, tests or validation pass, documented,
  runs in Docker. (Solo: PRs are still used, self-reviewed with CI-style checks.)
- Tooling expected: Trello board (Backlog → Done, max 2 cards in progress), GitHub feature branches
  and PRs, Docker with locked versions and keys outside Git; one-command startup
  (`docker compose up --build`, then a dataset seed).

## Glossary (Persian ↔ English)

| فارسی          | English                  |
| -------------- | ------------------------ |
| اختیار خرید    | Call option              |
| اختیار فروش    | Put option               |
| دارایی پایه    | underlying asset         |
| قیمت اعمال     | strike                   |
| سررسید         | expiry                   |
| پریمیوم        | premium                  |
| وجه تضمین      | collateral / margin      |
| داده‌ی تیک     | tick data                |
| کندل           | candle                   |
| نوسان ضمنی     | implied volatility (IV)  |
| بازار اختیار   | options market           |
| روز معامله‌دار | trading day (had trades) |
