# Database Schema

## Stack and rules

- **PostgreSQL** (Docker) + **Prisma**. The crawler and the web app share one `schema.prisma`.
- The schema below is a **draft**. Fields marked `(verify)` depend on what Step 1 finds in the real
  API (see `02-tsetmc-api.md`). Update this doc whenever `schema.prisma` changes.
- Design rules:
  1. `Tick` is the huge table: narrow columns, a composite primary key plus one explicit
     `Tick(ts)` index (migration `0002`) for time-range scans, no JSON.
  2. Everything except the registry/job queue is **rebuildable from raw files**.
  3. Store times as UTC `timestamptz`; trading **dates** as Postgres `date` (Tehran calendar day).
  4. Keep raw provenance: every `RawFile` row records path, size, hash and HTTP status.
  5. Prices are integers in rials; never floats for prices.

## Prisma schema (draft)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum OptionType {
  CALL
  PUT
}

enum JobKind {
  DISCOVER_DAY      // list instruments traded on a given day
  INSTRUMENT_INFO   // identity/details of one insCode
  DAILY_HISTORY     // daily bars of one instrument
  TICKS             // ticks of one instrument on one day
}

enum JobStatus {
  PENDING
  RUNNING
  DONE
  FAILED            // gave up after max attempts
  SKIPPED           // intentionally not fetched (e.g. no trades that day)
}

enum QualityStatus {
  OK                // ticks match the daily trade count within threshold
  MISMATCH          // raw exists but counts differ beyond threshold
  MISSING_RAW       // daily row says trades happened, no raw file
  NO_DAILY          // raw exists but no daily row to compare with
  PARSE_ERROR       // raw exists but could not be parsed/validated
}

enum Timeframe {
  M1
  M5
  M15
  H1
}

// The 25 underlying assets of the options market.
model Underlying {
  id          Int          @id @default(autoincrement())
  insCode     String       @unique
  symbol      String                    // Persian symbol
  name        String?
  instruments Instrument[]
}

// One row per option contract (call or put), active or expired.
model Instrument {
  id            Int          @id @default(autoincrement())
  insCode       String       @unique
  symbol        String                  // Persian contract symbol
  name          String?
  optionType    OptionType?             // null until classified
  underlyingId  Int?
  underlying    Underlying?  @relation(fields: [underlyingId], references: [id])
  strike        Int?                    // rials; from option-watch `strikePrice` or parsed from lVal30
  expiry        DateTime?    @db.Date   // Gregorian; option-watch `endDate`, else converted from Jalali in the name
  contractSize  Int?                    // GetInstrumentInfo.contractSize (1000 on sampled options)
  typeCode      String?                 // evidence: yVal (`311` call, `312` put) plus name prefix
  firstTradeDay DateTime?    @db.Date
  lastTradeDay  DateTime?    @db.Date
  createdAt     DateTime     @default(now())

  dailyBars     DailyBar[]
  quality       QualityReport[]
  candles       Candle[]

  @@index([underlyingId, expiry])
}

// Daily history row per instrument per trading day. Reference for the quality check.
model DailyBar {
  instrumentId Int
  instrument   Instrument @relation(fields: [instrumentId], references: [id])
  date         DateTime   @db.Date
  priceFirst   Int?
  priceLast    Int?
  priceClose   Int?
  priceHigh    Int?
  priceLow     Int?
  volume       BigInt?
  tradeCount   Int?                     // ClosingPrice.zTotTran; quality match vs tick count

  @@id([instrumentId, date])
  @@index([date])
}

// Crawl work queue. One row per unit of work; `key` makes enqueueing idempotent.
model CrawlJob {
  id         Int       @id @default(autoincrement())
  key        String    @unique          // e.g. "TICKS:{insCode}:{yyyymmdd}"
  kind       JobKind
  insCode    String?
  date       DateTime? @db.Date
  status     JobStatus @default(PENDING)
  attempts   Int       @default(0)
  nextRunAt  DateTime  @default(now())  // for backoff
  httpStatus Int?
  lastError  String?
  createdAt  DateTime  @default(now())
  updatedAt  DateTime  @updatedAt
  finishedAt DateTime?

  @@index([status, kind, nextRunAt])
}

// Index of raw files on disk (the files themselves are the source of truth).
model RawFile {
  id           Int       @id @default(autoincrement())
  kind         JobKind
  insCode      String?
  date         DateTime? @db.Date
  path         String                    // relative to RAW_DATA_DIR
  bytes        Int
  sha256       String
  httpStatus   Int
  fetchedAt    DateTime  @default(now())

  @@unique([kind, insCode, date])
}

enum CrawlDesiredState {
  RUNNING
  PAUSED
}

// Single row (id = 1, created by the first migration/seed). The web UI writes desiredState;
// the worker obeys it and writes the heartbeat, its current state, and postProgress while an
// offline clean/candle pass runs (the status API turns that into the ETA shown on the crawl page).
model CrawlControl {
  id            Int               @id                  // always 1
  desiredState  CrawlDesiredState @default(PAUSED)
  kinds         JobKind[]                              // job kinds the worker may process
  blocked       Boolean           @default(false)      // circuit breaker tripped
  blockedReason String?
  workerState   String?    // RUNNING, PAUSED, IDLE_SCHEDULE, IDLE_MARKET_HOURS, IDLE_QUEUE, POST_PROCESSING, BLOCKED, DISK_LOW
  currentJobKey String?
  heartbeatAt   DateTime?
  postProgress  Json?      // pace of the offline clean/candle pass; null when no pass is running
  updatedAt     DateTime          @updatedAt
}

// Clean ticks. Huge table: keep it narrow.
model Tick {
  instrumentId Int
  ts           DateTime  @db.Timestamptz(0)   // UTC
  seq          Int                            // order within same second, assigned by cleaner
  price        Int
  volume       Int
  tranNo       Int?                           // tradeHistory.nTran (1 = first trade of the day)

  @@id([instrumentId, ts, seq])
}

// One row per instrument per day: how well ticks match the daily row.
model QualityReport {
  instrumentId   Int
  instrument     Instrument    @relation(fields: [instrumentId], references: [id])
  date           DateTime      @db.Date
  status         QualityStatus
  ticksParsed    Int           @default(0)
  ticksRejected  Int           @default(0)
  dailyTradeCount Int?
  matchRatio     Float?                     // min(ticks, daily) / max(ticks, daily)
  notes          String?
  computedAt     DateTime      @default(now())

  @@id([instrumentId, date])
  @@index([status])
  @@index([date])                          // date-scoped quality runs
}

// Precomputed candles (Excellent level).
model Candle {
  instrumentId Int
  instrument   Instrument @relation(fields: [instrumentId], references: [id])
  timeframe    Timeframe
  bucketStart  DateTime   @db.Timestamptz(0)
  open         Int
  high         Int
  low          Int
  close        Int
  volume       BigInt
  trades       Int

  @@id([instrumentId, timeframe, bucketStart])
}
```

## Notes

- **No foreign key on `Tick.instrumentId`** is deliberate (faster bulk `COPY`, less index/overhead).
  The cleaner guarantees the instrument exists. If a FK is wanted for the report, add it via raw SQL
  migration and measure the cost.
- **Primary key `(instrumentId, ts, seq)`** gives time-range scans per contract and uniqueness. `seq`
  is the cleaner's **0-based position inside one Tehran second**, assigned after sorting the rows by
  ascending `nTran` (1 = first trade of the day; a row with no `nTran` keeps its reverse-of-API
  position instead of a guess). It is not `nTran` itself, which is stored separately in `tranNo`.
  `canceled` is not stored; the cleaner **drops** those rows and counts them as `rejected.canceled`.
  The site's daily `tradeCount` excludes canceled trades (measured: `rows − canceled == dailyTradeCount`
  on 42 of the 43 non-empty MISMATCH days in the 10-day backfill), so keeping them made every day with
  a cancellation read as `MISMATCH`. The count stays in `QualityReport.notes`, so nothing disappears
  silently.
- **`QualityReport.notes` is JSON** (`{"notes": [...], "rejected": {reason: count}}`) so the rejected
  breakdown is queryable without re-reading raw files. Rows written straight from SQL
  (`MISSING_RAW`) hold a plain sentence, so readers must accept both — see `decodeQualityNotes()`.
- **`Candle.bucketStart`** is stored in UTC but computed in **Tehran wall-clock** buckets, so an H1
  candle starts at 10:00 Tehran = 06:30Z. Candles are derived from `Tick` and can always be rebuilt.
- **Partitioning** (monthly) is _optional_; Prisma does not manage it. Add only if queries or
  maintenance become slow, via a raw SQL migration, and document it here.
- **Last known premium** is a query pattern, not a table (see `06-cleaning-quality.md`).
- **Seeding**: `fixtures/seed/` contains a tiny dataset (a few contracts, a few days) so the app
  works after `docker compose up` without a crawl.
- Volumes: `volume` as `Int` assumes option ticks stay below ~2.1B shares per trade; the cleaner
  validates and rejects (and reports) anything larger rather than overflowing.
