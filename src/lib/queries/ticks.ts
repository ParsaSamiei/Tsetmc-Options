import { Prisma, type PrismaClient } from "@prisma/client";
import type { TickCursor } from "./cursor";

export type TickOrder = "asc" | "desc";

export type TickPageRow = {
  instrumentId: number;
  ts: Date;
  seq: number;
  price: number;
  volume: number;
  tranNo: number | null;
};

export type TickPage = { rows: TickPageRow[]; nextCursor: TickCursor | null };

function cursorFor(row: TickPageRow): TickCursor {
  return {
    ts: row.ts.toISOString(),
    instrumentId: row.instrumentId,
    seq: row.seq,
  };
}

/**
 * One page of a contract's ticks for a day. `(ts, seq)` is the primary key, so the scan is an index
 * range in either direction and the cursor is exact — no offset pagination over millions of rows.
 * `desc` reads the day backwards from its last trade, which is what the contract page wants: the
 * interesting ticks are the recent ones, and page 1 should not require scrolling through the whole
 * session to reach them. The cursor then means "everything older than this", in the same tuple order.
 */
export async function pageTicks(
  prisma: PrismaClient,
  opts: {
    instrumentId: number;
    from: Date;
    to: Date;
    limit: number;
    cursor?: TickCursor | null;
    order?: TickOrder;
  },
): Promise<TickPage> {
  const desc = (opts.order ?? "asc") === "desc";
  const rows = await prisma.$queryRaw<TickPageRow[]>`
    SELECT "instrumentId", ts, seq, price, volume, "tranNo"
    FROM "Tick"
    WHERE "instrumentId" = ${opts.instrumentId}
      AND ts >= ${opts.from}::timestamptz
      AND ts < ${opts.to}::timestamptz
      AND (${opts.cursor?.ts ?? null}::timestamptz IS NULL
           OR (ts, seq) ${desc ? Prisma.sql`<` : Prisma.sql`>`}
              (${opts.cursor?.ts ?? null}::timestamptz, ${opts.cursor?.seq ?? 0}::int))
    ORDER BY ts ${desc ? Prisma.sql`DESC` : Prisma.sql`ASC`},
             seq ${desc ? Prisma.sql`DESC` : Prisma.sql`ASC`}
    LIMIT ${opts.limit + 1}
  `;
  const hasMore = rows.length > opts.limit;
  const kept = hasMore ? rows.slice(0, opts.limit) : rows;
  const last = kept[kept.length - 1];
  return { rows: kept, nextCursor: hasMore && last ? cursorFor(last) : null };
}

export type StreamRow = TickPageRow;

/**
 * The course's "stream": every contract of one underlying for one day, merged in time order.
 * This reads many index ranges, so it is capped by the caller and measured before the page gets
 * any wider (docs/06).
 */
export async function pageStream(
  prisma: PrismaClient,
  opts: {
    underlyingId: number;
    from: Date;
    to: Date;
    limit: number;
    cursor?: TickCursor | null;
  },
): Promise<TickPage> {
  const rows = await prisma.$queryRaw<StreamRow[]>`
    SELECT t."instrumentId", t.ts, t.seq, t.price, t.volume, t."tranNo"
    FROM "Tick" t
    JOIN "Instrument" i ON i."id" = t."instrumentId"
    WHERE i."underlyingId" = ${opts.underlyingId}
      AND t.ts >= ${opts.from}::timestamptz
      AND t.ts < ${opts.to}::timestamptz
      AND (${opts.cursor?.ts ?? null}::timestamptz IS NULL
           OR (t.ts, t."instrumentId", t.seq) > (
                ${opts.cursor?.ts ?? null}::timestamptz,
                ${opts.cursor?.instrumentId ?? 0}::int,
                ${opts.cursor?.seq ?? 0}::int))
    ORDER BY t.ts, t."instrumentId", t.seq
    LIMIT ${opts.limit + 1}
  `;
  const hasMore = rows.length > opts.limit;
  const kept = hasMore ? rows.slice(0, opts.limit) : rows;
  const last = kept[kept.length - 1];
  return {
    rows: kept,
    nextCursor:
      hasMore && last
        ? {
            ts: last.ts.toISOString(),
            instrumentId: last.instrumentId,
            seq: last.seq,
          }
        : null,
  };
}

export type LastPrice = { price: number; ts: Date; seq: number } | null;

/**
 * "No trades between 10:06 and 10:40 — what was the price?": the last **traded** price at or
 * before `at`. Not a bid/ask and not a fair value; the PK makes it a single index lookup.
 */
export async function lastPriceBefore(
  prisma: PrismaClient,
  opts: { instrumentId: number; at: Date },
): Promise<LastPrice> {
  const rows = await prisma.$queryRaw<
    { price: number; ts: Date; seq: number }[]
  >`
    SELECT price, ts, seq
    FROM "Tick"
    WHERE "instrumentId" = ${opts.instrumentId} AND ts <= ${opts.at}::timestamptz
    ORDER BY ts DESC, seq DESC
    LIMIT 1
  `;
  const row = rows[0];
  return row ? { price: row.price, ts: row.ts, seq: row.seq } : null;
}

export type ChainRow = {
  instrumentId: number;
  symbol: string;
  insCode: string;
  optionType: string;
  strike: number | null;
  price: number | null;
  ts: Date | null;
};

/**
 * Option chain as of a moment: for every contract of one underlying and expiry, its last traded
 * premium at or before `at`. `LEFT JOIN LATERAL` keeps contracts that had not traded yet, which is
 * the honest answer for an illiquid strike (price null).
 */
export async function optionChain(
  prisma: PrismaClient,
  opts: { underlyingId: number; expiry: Date; at: Date },
): Promise<ChainRow[]> {
  return prisma.$queryRaw<ChainRow[]>`
    SELECT i."id" AS "instrumentId", i."symbol", i."insCode", i."optionType"::text AS "optionType",
           i."strike", lt.price, lt.ts
    FROM "Instrument" i
    LEFT JOIN LATERAL (
      SELECT price, ts FROM "Tick"
      WHERE "instrumentId" = i."id" AND ts <= ${opts.at}::timestamptz
      ORDER BY ts DESC, seq DESC LIMIT 1
    ) lt ON true
    WHERE i."underlyingId" = ${opts.underlyingId}
      AND i."expiry" = ${opts.expiry}::date
      AND i."optionType" IS NOT NULL
    ORDER BY i."strike", i."optionType"
  `;
}

export function tickDayBounds(day: Date): { from: Date; to: Date } {
  const from = new Date(
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()),
  );
  return { from, to: new Date(from.getTime() + 24 * 60 * 60 * 1000) };
}
