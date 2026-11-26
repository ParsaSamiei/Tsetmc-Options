import type { PrismaClient } from "@prisma/client";
import type { Pool } from "pg";
import {
  cleanTradeHistory,
  emptyRejections,
  matchRatio,
  qualityStatus,
} from "@/lib/clean";
import { encodeQualityNotes } from "@/lib/qualityNotes";
import { formatYyyymmdd, toYyyymmdd, yyyymmddToUtcDate } from "@/lib/dates";
import { readGzip } from "./rawStore";
import { copyTicks, withTransaction } from "./copy";

export type CleanSummary = {
  filesRead: number;
  filesSkippedNoInstrument: number;
  ticksWritten: number;
  ticksRejected: number;
  byStatus: Record<string, number>;
  missingRaw: number;
  reasons: Record<string, number>;
  notes: string[];
};

type TickFile = {
  insCode: string;
  date: Date;
  path: string;
  instrumentId: number;
};

function dayRange(range?: { from?: string; to?: string }) {
  const from = range?.from
    ? yyyymmddToUtcDate(toYyyymmdd(range.from))
    : undefined;
  const to = range?.to ? yyyymmddToUtcDate(toYyyymmdd(range.to)) : undefined;
  return { from, to };
}

async function listTickFiles(
  prisma: PrismaClient,
  opts: { from?: string; to?: string; insCode?: string; limit?: number },
): Promise<{ files: TickFile[]; skipped: number }> {
  const { from, to } = dayRange(opts);
  const raws = await prisma.rawFile.findMany({
    where: {
      kind: "TICKS",
      // Only a successful response is a tick payload. A failed re-fetch keeps its body on disk
      // (raw is sacred), and cleaning that HTML would report PARSE_ERROR over the day's last good
      // Tick rows for no reason; the stored QualityReport stays as it was.
      httpStatus: 200,
      ...(opts.insCode ? { insCode: opts.insCode } : {}),
      ...(from || to
        ? {
            date: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    },
    orderBy: [{ insCode: "asc" }, { date: "asc" }],
  });

  const codes = [...new Set(raws.map((row) => row.insCode ?? ""))];
  const instruments = await prisma.instrument.findMany({
    where: { insCode: { in: codes } },
    select: { id: true, insCode: true },
  });
  const byIns = new Map(instruments.map((row) => [row.insCode, row.id]));

  const files: TickFile[] = [];
  let skipped = 0;
  for (const row of raws) {
    const instrumentId = row.insCode ? byIns.get(row.insCode) : undefined;
    if (!instrumentId || !row.date) {
      skipped += 1;
      continue;
    }
    files.push({
      insCode: row.insCode ?? "",
      date: row.date,
      path: row.path,
      instrumentId,
    });
    if (opts.limit && files.length >= opts.limit) break;
  }
  return { files, skipped };
}

/**
 * How many files `cleanTicks` will process for a range, without loading them. Mirrors the
 * `listTickFiles` filter (TICKS, httpStatus 200, a known instrument, a non-null date) so the
 * progress total named up front matches the work actually done.
 */
export async function countTickFiles(
  prisma: PrismaClient,
  range?: { from?: string; to?: string },
): Promise<number> {
  const { from, to } = dayRange(range);
  const rows = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT count(*)::bigint AS n
    FROM "RawFile" r
    JOIN "Instrument" i ON i."insCode" = r."insCode"
    WHERE r."kind" = 'TICKS'
      AND r."httpStatus" = 200
      AND r."date" IS NOT NULL
      AND (${from ?? null}::timestamptz IS NULL OR r."date" >= ${from ?? null})
      AND (${to ?? null}::timestamptz IS NULL OR r."date" <= ${to ?? null})
  `;
  return Number(rows[0]?.n ?? 0);
}

async function dailyCounts(
  prisma: PrismaClient,
  instrumentIds: number[],
): Promise<Map<string, number>> {
  const bars = await prisma.dailyBar.findMany({
    where: { instrumentId: { in: instrumentIds } },
    select: { instrumentId: true, date: true, tradeCount: true },
  });
  const map = new Map<string, number>();
  for (const bar of bars) {
    if (bar.tradeCount === null) continue;
    map.set(`${bar.instrumentId}:${formatYyyymmdd(bar.date)}`, bar.tradeCount);
  }
  return map;
}

/**
 * Rebuild `Tick` and `QualityReport` from the raw gzip files. No network, deterministic:
 * each day is deleted and re-written inside one transaction, so reruns are safe (docs/06).
 */
export async function cleanTicks(opts: {
  prisma: PrismaClient;
  pool: Pool;
  rawRoot: string;
  from?: string;
  to?: string;
  insCode?: string;
  limit?: number;
  dryRun: boolean;
  sessionStart?: number;
  sessionEnd?: number;
  /** called once per file as it finishes, so a caller can report live progress */
  onFile?: () => void;
}): Promise<CleanSummary> {
  const summary: CleanSummary = {
    filesRead: 0,
    filesSkippedNoInstrument: 0,
    ticksWritten: 0,
    ticksRejected: 0,
    byStatus: {},
    missingRaw: 0,
    reasons: {},
    notes: [],
  };

  const { files, skipped } = await listTickFiles(opts.prisma, opts);
  summary.filesSkippedNoInstrument = skipped;
  if (files.length === 0) {
    summary.missingRaw = await reportMissingRaw(opts.prisma, opts);
    return summary;
  }

  const counts = await dailyCounts(opts.prisma, [
    ...new Set(files.map((file) => file.instrumentId)),
  ]);
  const client = await opts.pool.connect();

  try {
    for (const file of files) {
      const yyyymmdd = formatYyyymmdd(file.date);
      const daily = counts.get(`${file.instrumentId}:${yyyymmdd}`) ?? null;
      summary.filesRead += 1;

      if (opts.dryRun) {
        const body = readGzip(opts.rawRoot, file.path).toString("utf8");
        const cleaned = cleanTradeHistory(body, yyyymmdd, {
          sessionStart: opts.sessionStart,
          sessionEnd: opts.sessionEnd,
        });
        const status = qualityStatus({
          ticksParsed: cleaned.ticks.length,
          dailyTradeCount: daily,
          hadRaw: true,
          parseFailed: false,
        });
        summary.byStatus[status] = (summary.byStatus[status] ?? 0) + 1;
        summary.ticksWritten += cleaned.ticks.length;
        summary.ticksRejected += cleaned.rejectedTotal;
        opts.onFile?.();
        continue;
      }

      let cleaned;
      let parseFailed = false;
      let note: string | null = null;
      try {
        const body = readGzip(opts.rawRoot, file.path).toString("utf8");
        cleaned = cleanTradeHistory(body, yyyymmdd, {
          sessionStart: opts.sessionStart,
          sessionEnd: opts.sessionEnd,
        });
      } catch (error) {
        parseFailed = true;
        note = error instanceof Error ? error.message : String(error);
        summary.notes.push(`${file.insCode}/${yyyymmdd}: ${note}`);
      }

      const ticks = cleaned?.ticks ?? [];
      const rejected = cleaned?.rejectedTotal ?? 0;
      const ratio = parseFailed ? null : matchRatio(ticks.length, daily);
      const status = qualityStatus({
        ticksParsed: ticks.length,
        dailyTradeCount: daily,
        hadRaw: true,
        parseFailed,
      });
      const notes = [
        ...(cleaned?.notes ?? []),
        ...(note ? [note] : []),
        ...(daily === null ? ["no DailyBar row to compare against"] : []),
      ];
      const rejectedByReason = cleaned?.rejected ?? emptyRejections();

      const dayStart = yyyymmddToUtcDate(yyyymmdd);
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

      await withTransaction(client, async () => {
        await client.query(
          `DELETE FROM "Tick" WHERE "instrumentId" = $1 AND ts >= $2 AND ts < $3`,
          [file.instrumentId, dayStart, dayEnd],
        );
        await copyTicks(
          client,
          ticks.map((tick) => ({ instrumentId: file.instrumentId, ...tick })),
        );
        await client.query(
          `INSERT INTO "QualityReport"
             ("instrumentId", "date", "status", "ticksParsed", "ticksRejected",
              "dailyTradeCount", "matchRatio", "notes", "computedAt")
           VALUES ($1, $2, $3::"QualityStatus", $4, $5, $6, $7, $8, now())
           ON CONFLICT ("instrumentId", "date") DO UPDATE SET
             "status" = EXCLUDED."status",
             "ticksParsed" = EXCLUDED."ticksParsed",
             "ticksRejected" = EXCLUDED."ticksRejected",
             "dailyTradeCount" = EXCLUDED."dailyTradeCount",
             "matchRatio" = EXCLUDED."matchRatio",
             "notes" = EXCLUDED."notes",
             "computedAt" = now()`,
          [
            file.instrumentId,
            dayStart,
            status,
            ticks.length,
            rejected,
            daily,
            ratio,
            encodeQualityNotes({ notes, rejected: rejectedByReason }),
          ],
        );
      });

      summary.ticksWritten += ticks.length;
      summary.ticksRejected += rejected;
      summary.byStatus[status] = (summary.byStatus[status] ?? 0) + 1;
      for (const [reason, count] of Object.entries(rejectedByReason)) {
        if (count > 0) {
          summary.reasons[reason] = (summary.reasons[reason] ?? 0) + count;
        }
      }
      opts.onFile?.();
    }
  } finally {
    client.release();
  }

  summary.missingRaw = await reportMissingRaw(opts.prisma, opts);
  return summary;
}

/**
 * Days the daily row says had trades but for which no successful raw tick file exists are
 * recorded as MISSING_RAW. Honest gaps are a deliverable, not something to average away (docs/06).
 * An error body kept as raw (a 502 HTML page) is not a tick payload, so a day whose only raw is
 * one of those is just as missing. A day that already has a real report keeps it: a failed
 * re-fetch must not erase the last good cleaning while its Tick rows still stand.
 *
 * `matchRatio` is NULL, not 0: with no ticks there is nothing to compare, so a missing day is
 * "not comparable" rather than "0% match". It stays a MISSING_RAW gap (and still counts against
 * coverage), but it does not drag down the excellent ratio, which judges only days we have data for.
 */
export async function reportMissingRaw(
  prisma: PrismaClient,
  opts: { from?: string; to?: string; insCode?: string },
): Promise<number> {
  const { from, to } = dayRange(opts);
  const result = await prisma.$executeRaw`
    INSERT INTO "QualityReport"
      ("instrumentId", "date", "status", "ticksParsed", "ticksRejected",
       "dailyTradeCount", "matchRatio", "notes", "computedAt")
    SELECT d."instrumentId", d."date", 'MISSING_RAW'::"QualityStatus", 0, 0,
           d."tradeCount", NULL, 'daily row has trades but no raw tick file', now()
    FROM "DailyBar" d
    JOIN "Instrument" i ON i."id" = d."instrumentId"
    WHERE d."tradeCount" > 0
      AND (${opts.insCode ?? null}::text IS NULL OR i."insCode" = ${opts.insCode ?? null})
      AND (${from ?? null}::timestamptz IS NULL OR d."date" >= ${from ?? null})
      AND (${to ?? null}::timestamptz IS NULL OR d."date" <= ${to ?? null})
      AND NOT EXISTS (
        SELECT 1 FROM "RawFile" r
        WHERE r."kind" = 'TICKS' AND r."insCode" = i."insCode" AND r."date" = d."date"
          AND r."httpStatus" = 200
      )
      AND NOT EXISTS (
        SELECT 1 FROM "QualityReport" q
        WHERE q."instrumentId" = d."instrumentId" AND q."date" = d."date"
          AND q."status" <> 'MISSING_RAW'::"QualityStatus"
      )
    ON CONFLICT ("instrumentId", "date") DO UPDATE SET
      "status" = 'MISSING_RAW'::"QualityStatus",
      "ticksParsed" = 0,
      "ticksRejected" = 0,
      "dailyTradeCount" = EXCLUDED."dailyTradeCount",
      "matchRatio" = NULL,
      "notes" = EXCLUDED."notes",
      "computedAt" = now()
  `;
  return result;
}
