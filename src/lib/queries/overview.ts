import type { PrismaClient } from "@prisma/client";

export type OverviewFigures = {
  underlyings: number;
  contracts: number;
  /** Distinct days the cleaner produced ticks for; the honest, cheap version of "days with ticks". */
  cleanedDays: number;
  /** `pg_class.reltuples` is the planner estimate, so the UI must label it approximate (docs/08). */
  ticksEstimate: number;
};

export async function overviewFigures(
  prisma: PrismaClient,
): Promise<OverviewFigures> {
  const rows = await prisma.$queryRaw<
    {
      underlyings: bigint;
      contracts: bigint;
      cleaned_days: bigint;
      ticks: bigint;
    }[]
  >`
    SELECT (SELECT count(*)::bigint FROM "Underlying") AS underlyings,
           (SELECT count(*)::bigint FROM "Instrument") AS contracts,
           (SELECT count(DISTINCT "date")::bigint FROM "QualityReport"
             WHERE "ticksParsed" > 0) AS cleaned_days,
           (SELECT GREATEST(c.reltuples, 0)::bigint AS ticks
             FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE c.relname = 'Tick' AND n.nspname = 'public') AS ticks
  `;
  const row = rows[0];
  return {
    underlyings: Number(row?.underlyings ?? 0),
    contracts: Number(row?.contracts ?? 0),
    cleanedDays: Number(row?.cleaned_days ?? 0),
    ticksEstimate: Number(row?.ticks ?? 0),
  };
}

export type ExpiryBucket = { expiry: string; contracts: number };

/** The chain page needs the expiries that actually exist for one underlying. */
export async function expiriesForUnderlying(
  prisma: PrismaClient,
  underlyingId: number,
): Promise<ExpiryBucket[]> {
  const rows = await prisma.$queryRaw<{ expiry: Date; contracts: bigint }[]>`
    SELECT "expiry", count(*)::bigint AS contracts
    FROM "Instrument"
    WHERE "underlyingId" = ${underlyingId} AND "expiry" IS NOT NULL AND "optionType" IS NOT NULL
    GROUP BY "expiry"
    ORDER BY "expiry"
  `;
  return rows.map((row) => ({
    expiry: row.expiry.toISOString().slice(0, 10),
    contracts: Number(row.contracts),
  }));
}

export type DayBucket = { date: string; ticks: number };

/**
 * Days that have ticks for one underlying, used by the chain day picker. Sums the cleaner's
 * per-day counts from `QualityReport` (written in the same transaction as the ticks) instead of
 * aggregating every tick row of every contract — that scan took seconds on a liquid underlying.
 */
export async function daysForUnderlying(
  prisma: PrismaClient,
  underlyingId: number,
  limit = 60,
): Promise<DayBucket[]> {
  const rows = await prisma.$queryRaw<{ date: Date; ticks: bigint }[]>`
    SELECT q."date", sum(q."ticksParsed")::bigint AS ticks
    FROM "QualityReport" q
    JOIN "Instrument" i ON i."id" = q."instrumentId"
    WHERE i."underlyingId" = ${underlyingId} AND q."ticksParsed" > 0
    GROUP BY q."date"
    ORDER BY q."date" DESC
    LIMIT ${limit}
  `;
  return rows
    .map((row) => ({
      date: row.date.toISOString().slice(0, 10),
      ticks: Number(row.ticks),
    }))
    .reverse();
}
