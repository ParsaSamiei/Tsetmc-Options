-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."OptionType" AS ENUM ('CALL', 'PUT');

-- CreateEnum
CREATE TYPE "public"."JobKind" AS ENUM ('DISCOVER_DAY', 'INSTRUMENT_INFO', 'DAILY_HISTORY', 'TICKS');

-- CreateEnum
CREATE TYPE "public"."JobStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "public"."QualityStatus" AS ENUM ('OK', 'MISMATCH', 'MISSING_RAW', 'NO_DAILY', 'PARSE_ERROR');

-- CreateEnum
CREATE TYPE "public"."Timeframe" AS ENUM ('M1', 'M5', 'M15', 'H1');

-- CreateEnum
CREATE TYPE "public"."CrawlDesiredState" AS ENUM ('RUNNING', 'PAUSED');

-- CreateTable
CREATE TABLE "public"."Underlying" (
    "id" SERIAL NOT NULL,
    "insCode" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT,

    CONSTRAINT "Underlying_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Instrument" (
    "id" SERIAL NOT NULL,
    "insCode" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT,
    "optionType" "public"."OptionType",
    "underlyingId" INTEGER,
    "strike" INTEGER,
    "expiry" DATE,
    "contractSize" INTEGER,
    "typeCode" TEXT,
    "firstTradeDay" DATE,
    "lastTradeDay" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Instrument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DailyBar" (
    "instrumentId" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "priceFirst" INTEGER,
    "priceLast" INTEGER,
    "priceClose" INTEGER,
    "priceHigh" INTEGER,
    "priceLow" INTEGER,
    "volume" BIGINT,
    "tradeCount" INTEGER,

    CONSTRAINT "DailyBar_pkey" PRIMARY KEY ("instrumentId","date")
);

-- CreateTable
CREATE TABLE "public"."CrawlJob" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "kind" "public"."JobKind" NOT NULL,
    "insCode" TEXT,
    "date" DATE,
    "status" "public"."JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "httpStatus" INTEGER,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "CrawlJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RawFile" (
    "id" SERIAL NOT NULL,
    "kind" "public"."JobKind" NOT NULL,
    "insCode" TEXT,
    "date" DATE,
    "path" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "httpStatus" INTEGER NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RawFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CrawlControl" (
    "id" INTEGER NOT NULL,
    "desiredState" "public"."CrawlDesiredState" NOT NULL DEFAULT 'PAUSED',
    "kinds" "public"."JobKind"[],
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "blockedReason" TEXT,
    "workerState" TEXT,
    "currentJobKey" TEXT,
    "heartbeatAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrawlControl_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Tick" (
    "instrumentId" INTEGER NOT NULL,
    "ts" TIMESTAMPTZ(0) NOT NULL,
    "seq" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "volume" INTEGER NOT NULL,
    "tranNo" INTEGER,

    CONSTRAINT "Tick_pkey" PRIMARY KEY ("instrumentId","ts","seq")
);

-- CreateTable
CREATE TABLE "public"."QualityReport" (
    "instrumentId" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "status" "public"."QualityStatus" NOT NULL,
    "ticksParsed" INTEGER NOT NULL DEFAULT 0,
    "ticksRejected" INTEGER NOT NULL DEFAULT 0,
    "dailyTradeCount" INTEGER,
    "matchRatio" DOUBLE PRECISION,
    "notes" TEXT,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QualityReport_pkey" PRIMARY KEY ("instrumentId","date")
);

-- CreateTable
CREATE TABLE "public"."Candle" (
    "instrumentId" INTEGER NOT NULL,
    "timeframe" "public"."Timeframe" NOT NULL,
    "bucketStart" TIMESTAMPTZ(0) NOT NULL,
    "open" INTEGER NOT NULL,
    "high" INTEGER NOT NULL,
    "low" INTEGER NOT NULL,
    "close" INTEGER NOT NULL,
    "volume" BIGINT NOT NULL,
    "trades" INTEGER NOT NULL,

    CONSTRAINT "Candle_pkey" PRIMARY KEY ("instrumentId","timeframe","bucketStart")
);

-- CreateIndex
CREATE UNIQUE INDEX "Underlying_insCode_key" ON "public"."Underlying"("insCode");

-- CreateIndex
CREATE UNIQUE INDEX "Instrument_insCode_key" ON "public"."Instrument"("insCode");

-- CreateIndex
CREATE INDEX "Instrument_underlyingId_expiry_idx" ON "public"."Instrument"("underlyingId", "expiry");

-- CreateIndex
CREATE INDEX "DailyBar_date_idx" ON "public"."DailyBar"("date");

-- CreateIndex
CREATE UNIQUE INDEX "CrawlJob_key_key" ON "public"."CrawlJob"("key");

-- CreateIndex
CREATE INDEX "CrawlJob_status_kind_nextRunAt_idx" ON "public"."CrawlJob"("status", "kind", "nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "RawFile_kind_insCode_date_key" ON "public"."RawFile"("kind", "insCode", "date");

-- CreateIndex
CREATE INDEX "QualityReport_status_idx" ON "public"."QualityReport"("status");

-- AddForeignKey
ALTER TABLE "public"."Instrument" ADD CONSTRAINT "Instrument_underlyingId_fkey" FOREIGN KEY ("underlyingId") REFERENCES "public"."Underlying"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DailyBar" ADD CONSTRAINT "DailyBar_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "public"."Instrument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."QualityReport" ADD CONSTRAINT "QualityReport_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "public"."Instrument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Candle" ADD CONSTRAINT "Candle_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "public"."Instrument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


INSERT INTO "public"."CrawlControl" (id, "desiredState", kinds, blocked, "updatedAt")
VALUES (1, 'PAUSED', ARRAY[]::"public"."JobKind"[], false, NOW());
