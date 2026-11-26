import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { decodeQualityNotes } from "@/lib/qualityNotes";

export type InstrumentFilters = {
  underlying?: string;
  type?: "CALL" | "PUT";
  expiryFrom?: string;
  expiryTo?: string;
  strikeMin?: number;
  strikeMax?: number;
  q?: string;
  hasTicks?: boolean;
  /** "active" = expiry today (Tehran) or later; "expired" = before today. Unknown expiry matches neither. */
  expiryState?: "active" | "expired";
  sort?: "symbol" | "expiryAsc" | "expiryDesc";
};

export type InstrumentRow = {
  id: number;
  insCode: string;
  symbol: string;
  name: string | null;
  optionType: string | null;
  strike: number | null;
  expiry: Date | null;
  underlyingInsCode: string | null;
  underlyingSymbol: string | null;
  underlyingName: string | null;
  firstTradeDay: Date | null;
  lastTradeDay: Date | null;
  tickDays: number;
  ticksTotal: number;
};

export type InstrumentPage = {
  rows: InstrumentRow[];
  total: number;
  page: number;
  pageSize: number;
};

/**
 * `underlying` accepts either the Latin symbol (`A`) or the underlying's insCode, because the UI
 * list shows both. Everything is parameterized; only the sort column is whitelisted.
 */
export async function listInstruments(
  prisma: PrismaClient,
  opts: InstrumentFilters & { page: number; pageSize: number },
): Promise<InstrumentPage> {
  const where = Prisma.sql`
    i."optionType" IS NOT NULL
    ${opts.type ? Prisma.sql`AND i."optionType" = ${opts.type}::"OptionType"` : Prisma.empty}
    ${opts.underlying ? Prisma.sql`AND (u."symbol" = ${opts.underlying} OR u."insCode" = ${opts.underlying})` : Prisma.empty}
    ${opts.expiryFrom ? Prisma.sql`AND i."expiry" >= ${opts.expiryFrom}::date` : Prisma.empty}
    ${opts.expiryTo ? Prisma.sql`AND i."expiry" <= ${opts.expiryTo}::date` : Prisma.empty}
    ${opts.strikeMin !== undefined ? Prisma.sql`AND i."strike" >= ${opts.strikeMin}` : Prisma.empty}
    ${opts.strikeMax !== undefined ? Prisma.sql`AND i."strike" <= ${opts.strikeMax}` : Prisma.empty}
    ${opts.q ? Prisma.sql`AND (i."symbol" ILIKE ${"%" + opts.q + "%"} OR i."insCode" ILIKE ${"%" + opts.q + "%"} OR i."name" ILIKE ${"%" + opts.q + "%"})` : Prisma.empty}
    ${opts.hasTicks === true ? Prisma.sql`AND EXISTS (SELECT 1 FROM "QualityReport" q WHERE q."instrumentId" = i."id" AND q."ticksParsed" > 0)` : Prisma.empty}
    ${opts.hasTicks === false ? Prisma.sql`AND NOT EXISTS (SELECT 1 FROM "QualityReport" q WHERE q."instrumentId" = i."id" AND q."ticksParsed" > 0)` : Prisma.empty}
    ${opts.expiryState === "active" ? Prisma.sql`AND i."expiry" >= (now() AT TIME ZONE 'Asia/Tehran')::date` : Prisma.empty}
    ${opts.expiryState === "expired" ? Prisma.sql`AND i."expiry" < (now() AT TIME ZONE 'Asia/Tehran')::date` : Prisma.empty}
  `;

  // Whitelisted orderings only; expiry sorts keep unknown expiries last in both directions and
  // fall back to the symbol order inside one expiry so pages stay stable.
  const orderBy =
    opts.sort === "expiryAsc"
      ? Prisma.sql`i."expiry" ASC NULLS LAST, i."symbol", i."strike", i."optionType"`
      : opts.sort === "expiryDesc"
        ? Prisma.sql`i."expiry" DESC NULLS LAST, i."symbol", i."strike", i."optionType"`
        : Prisma.sql`i."symbol", i."strike", i."optionType"`;

  const counts = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT count(*)::bigint AS total
    FROM "Instrument" i
    LEFT JOIN "Underlying" u ON u."id" = i."underlyingId"
    WHERE ${where}
  `;

  const offset = (opts.page - 1) * opts.pageSize;
  // Tick counts come from a lateral join over the page only, and from `QualityReport` rather
  // than `Tick`: the cleaner writes each day's ticks and its `ticksParsed` count in one
  // transaction, so the sums equal the stored rows without scanning millions of them (docs/06).
  const rows = await prisma.$queryRaw<InstrumentRow[]>`
    WITH filtered AS (
      SELECT i."id"
      FROM "Instrument" i
      LEFT JOIN "Underlying" u ON u."id" = i."underlyingId"
      WHERE ${where}
      ORDER BY ${orderBy}
      LIMIT ${opts.pageSize} OFFSET ${offset}
    )
    SELECT i."id", i."insCode", i."symbol", i."name", i."optionType"::text AS "optionType",
           i."strike", i."expiry", i."firstTradeDay", i."lastTradeDay",
           u."insCode" AS "underlyingInsCode", u."symbol" AS "underlyingSymbol",
           u."name" AS "underlyingName",
           COALESCE(td.days, 0)::int AS "tickDays",
           COALESCE(td.ticks, 0)::int AS "ticksTotal"
    FROM filtered f
    JOIN "Instrument" i ON i."id" = f."id"
    LEFT JOIN "Underlying" u ON u."id" = i."underlyingId"
    LEFT JOIN LATERAL (
      SELECT coalesce(sum("ticksParsed"), 0)::bigint AS ticks,
             count(*) FILTER (WHERE "ticksParsed" > 0)::bigint AS days
      FROM "QualityReport" WHERE "instrumentId" = i."id"
    ) td ON true
    ORDER BY ${orderBy}
  `;

  return {
    rows,
    total: Number(counts[0]?.total ?? 0),
    page: opts.page,
    pageSize: opts.pageSize,
  };
}

export type InstrumentDetail = InstrumentRow & {
  contractSize: number | null;
  typeCode: string | null;
  dailyDays: number;
  qualityDays: number;
};

export async function instrumentDetail(
  prisma: PrismaClient,
  id: number,
): Promise<InstrumentDetail | null> {
  const rows = await prisma.$queryRaw<InstrumentDetail[]>`
    SELECT i."id", i."insCode", i."symbol", i."name", i."optionType"::text AS "optionType",
           i."strike", i."expiry", i."firstTradeDay", i."lastTradeDay",
           i."contractSize", i."typeCode",
           u."insCode" AS "underlyingInsCode", u."symbol" AS "underlyingSymbol",
           u."name" AS "underlyingName",
           COALESCE(td.days, 0)::int AS "tickDays",
           COALESCE(td.ticks, 0)::int AS "ticksTotal",
           COALESCE(db.days, 0)::int AS "dailyDays",
           COALESCE(qr.days, 0)::int AS "qualityDays"
    FROM "Instrument" i
    LEFT JOIN "Underlying" u ON u."id" = i."underlyingId"
    LEFT JOIN (
      SELECT "instrumentId", coalesce(sum("ticksParsed"), 0)::bigint AS ticks,
             count(*) FILTER (WHERE "ticksParsed" > 0)::bigint AS days
      FROM "QualityReport" WHERE "instrumentId" = ${id} GROUP BY "instrumentId"
    ) td ON td."instrumentId" = i."id"
    LEFT JOIN (
      SELECT "instrumentId", count(*)::bigint AS days FROM "DailyBar" WHERE "instrumentId" = ${id} GROUP BY "instrumentId"
    ) db ON db."instrumentId" = i."id"
    LEFT JOIN (
      SELECT "instrumentId", count(*)::bigint AS days FROM "QualityReport" WHERE "instrumentId" = ${id} GROUP BY "instrumentId"
    ) qr ON qr."instrumentId" = i."id"
    WHERE i."id" = ${id}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

export async function instrumentByInsCode(
  prisma: PrismaClient,
  insCode: string,
): Promise<InstrumentDetail | null> {
  const found = await prisma.instrument.findUnique({
    where: { insCode },
    select: { id: true },
  });
  return found ? instrumentDetail(prisma, found.id) : null;
}

export type DayRow = {
  date: string;
  ticks: number;
  qualityStatus: string | null;
};

/**
 * The day picker only wants days that actually have ticks. `QualityReport` holds exactly those
 * days (`ticksParsed > 0`) with their counts, written in the same transaction as the ticks, so
 * this is one index range on a small table instead of a scan of the contract's whole tick history.
 */
export async function daysWithTicks(
  prisma: PrismaClient,
  instrumentId: number,
): Promise<DayRow[]> {
  const rows = await prisma.$queryRaw<
    { date: Date; ticks: number; qualityStatus: string }[]
  >`
    SELECT "date", "ticksParsed" AS "ticks", "status"::text AS "qualityStatus"
    FROM "QualityReport"
    WHERE "instrumentId" = ${instrumentId} AND "ticksParsed" > 0
    ORDER BY "date"
  `;
  return rows.map((row) => ({
    date: row.date.toISOString().slice(0, 10),
    ticks: row.ticks,
    qualityStatus: row.qualityStatus,
  }));
}

export type DailyRow = {
  date: Date;
  priceFirst: number | null;
  priceLast: number | null;
  priceClose: number | null;
  priceHigh: number | null;
  priceLow: number | null;
  volume: bigint | null;
  tradeCount: number | null;
};

export async function dailyBars(
  prisma: PrismaClient,
  opts: { instrumentId: number; from?: string; to?: string },
): Promise<DailyRow[]> {
  return prisma.$queryRaw<DailyRow[]>`
    SELECT "date", "priceFirst", "priceLast", "priceClose", "priceHigh", "priceLow",
           "volume", "tradeCount"
    FROM "DailyBar"
    WHERE "instrumentId" = ${opts.instrumentId}
      AND (${opts.from ?? null}::date IS NULL OR "date" >= ${opts.from ?? null}::date)
      AND (${opts.to ?? null}::date IS NULL OR "date" <= ${opts.to ?? null}::date)
    ORDER BY "date"
  `;
}

export type UnderlyingRow = {
  id: number;
  insCode: string;
  symbol: string;
  name: string | null;
  contracts: number;
  contractsWithTicks: number;
};

export async function listUnderlyings(
  prisma: PrismaClient,
): Promise<UnderlyingRow[]> {
  const rows = await prisma.$queryRaw<UnderlyingRow[]>`
    SELECT u."id", u."insCode", u."symbol", u."name",
           count(i."id")::int AS contracts,
           count(i."id") FILTER (WHERE EXISTS (
             SELECT 1 FROM "QualityReport" q
             WHERE q."instrumentId" = i."id" AND q."ticksParsed" > 0
           ))::int AS "contractsWithTicks"
    FROM "Underlying" u
    LEFT JOIN "Instrument" i ON i."underlyingId" = u."id"
    GROUP BY u."id", u."insCode", u."symbol", u."name"
    ORDER BY u."symbol", u."insCode"
  `;
  return rows;
}

export type QualityRow = {
  date: string;
  status: string;
  ticksParsed: number;
  ticksRejected: number;
  dailyTradeCount: number | null;
  matchRatio: number | null;
  rejected: Record<string, number>;
  notes: string[];
};

export async function qualityForInstrument(
  prisma: PrismaClient,
  opts: { instrumentId: number; from?: string; to?: string },
): Promise<QualityRow[]> {
  const rows = await prisma.$queryRaw<
    {
      date: Date;
      status: string;
      ticksParsed: number;
      ticksRejected: number;
      dailyTradeCount: number | null;
      matchRatio: number | null;
      notes: string | null;
    }[]
  >`
    SELECT "date", "status"::text AS "status", "ticksParsed", "ticksRejected",
           "dailyTradeCount", "matchRatio", "notes"
    FROM "QualityReport"
    WHERE "instrumentId" = ${opts.instrumentId}
      AND (${opts.from ?? null}::date IS NULL OR "date" >= ${opts.from ?? null}::date)
      AND (${opts.to ?? null}::date IS NULL OR "date" <= ${opts.to ?? null}::date)
    ORDER BY "date"
  `;
  return rows.map((row) => {
    const decoded = decodeQualityNotes(row.notes);
    return {
      date: row.date.toISOString().slice(0, 10),
      status: row.status,
      ticksParsed: row.ticksParsed,
      ticksRejected: row.ticksRejected,
      dailyTradeCount: row.dailyTradeCount,
      matchRatio: row.matchRatio,
      rejected: decoded.rejected,
      notes: decoded.notes,
    };
  });
}

export type GapListRow = {
  instrumentId: number;
  symbol: string;
  insCode: string;
  date: string;
  status: string;
  ticksParsed: number;
  ticksRejected: number;
  dailyTradeCount: number | null;
  matchRatio: number | null;
  notes: string;
};

export async function qualityGaps(
  prisma: PrismaClient,
  opts: { status?: string; page: number; pageSize: number },
): Promise<{ rows: GapListRow[]; total: number }> {
  const where = opts.status
    ? Prisma.sql`WHERE q."status" = ${opts.status}::"QualityStatus"`
    : Prisma.empty;
  const counts = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT count(*)::bigint AS total FROM "QualityReport" q ${where}
  `;
  const rows = await prisma.$queryRaw<
    (Omit<GapListRow, "date"> & { date: Date })[]
  >`
    SELECT q."instrumentId", i."symbol", i."insCode", q."date",
           q."status"::text AS "status", q."ticksParsed", q."ticksRejected",
           q."dailyTradeCount", q."matchRatio",
           COALESCE(q."notes", '') AS "notes"
    FROM "QualityReport" q
    JOIN "Instrument" i ON i."id" = q."instrumentId"
    ${where}
    ORDER BY CASE WHEN q."status" = 'OK'::"QualityStatus" THEN 1 ELSE 0 END,
             q."date" DESC, i."symbol", q."instrumentId"
    LIMIT ${opts.pageSize} OFFSET ${(opts.page - 1) * opts.pageSize}
  `;
  return {
    rows: rows.map((row) => ({
      ...row,
      date: row.date.toISOString().slice(0, 10),
    })),
    total: Number(counts[0]?.total ?? 0),
  };
}
