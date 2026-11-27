import { appendFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { formatYyyymmdd, yyyymmddToUtcDate } from "@/lib/dates";
import { cleanTradeHistory } from "@/lib/clean";
import { assertDisk, isTehranMarketHours } from "@/lib/guards";
import { completeJob } from "@/lib/queue";
import { tradeHistoryUrl } from "@/lib/tsetmc";
import { parseFlags } from "../crawler/src/flags";
import { createFetcher } from "../crawler/src/http";
import { cleanTicks } from "../crawler/src/clean";
import { openPool } from "../crawler/src/copy";
import { ticksRelative, writeGzipAtomic } from "../crawler/src/rawStore";

/**
 * One-off repair for days the first crawl left broken (docs/06, docs/api-findings):
 *
 * - MISMATCH days whose raw is a transient upstream answer — an empty `tradeHistory` on a day
 *   the daily bar says traded, or a bloated body that repeats the same trades and drops the
 *   tail. Asking the same URL again serves the full history (measured 2026-11-20).
 * - FAILED tick jobs, whose raw is a kept error page (502 HTML) or nothing at all.
 *
 * The normal worker cannot heal these: it skips a raw that parses with trades > 0, and the
 * empty-answer retry stops at `maxAttempts`. So this script asks once per day itself, and
 * replaces the stored raw ONLY when the new answer is better: more cleaned ticks than the day
 * already has, or the same count for a day whose raw is an error page. A worse or empty answer
 * never overwrites good data — the day keeps its raw, its ticks and its report, and is logged.
 *
 * `--from`/`--to` (Gregorian, inclusive) scope the repair to one range, e.g. Aban + Azar:
 * `npx tsx scripts/repairQuality.ts --from 2026-10-23 --to 2026-11-25 [--limit N] [--dry-run]`.
 * Env from `.env`. Without a range it repairs every broken day in the database.
 */

const LOG_PATH = path.join(process.cwd(), "data", "repair-quality.log");

type Target = {
  instrumentId: number;
  insCode: string;
  yyyymmdd: string;
  storedTicks: number;
  dailyTradeCount: number | null;
  rawHttpStatus: number | null;
  jobId: number | null;
};

function log(line: string): void {
  const stamped = `${new Date().toISOString()} ${line}`;
  process.stdout.write(`${stamped}\n`);
  appendFileSync(LOG_PATH, `${stamped}\n`);
}

/** MISMATCH reports plus FAILED tick jobs, merged into one list of contract-days. */
async function loadTargets(scope: {
  from?: string;
  to?: string;
}): Promise<Target[]> {
  const rows = await prisma.$queryRaw<
    {
      instrumentId: number;
      insCode: string;
      day: Date;
      storedTicks: number | null;
      dailyTradeCount: number | null;
      rawHttpStatus: number | null;
      jobId: number | null;
    }[]
  >`
    SELECT i.id AS "instrumentId",
           i."insCode",
           bad.date AS day,
           q."ticksParsed" AS "storedTicks",
           coalesce(q."dailyTradeCount", d."tradeCount") AS "dailyTradeCount",
           r."httpStatus" AS "rawHttpStatus",
           j.id AS "jobId"
    FROM (
      SELECT "instrumentId", date FROM "QualityReport" WHERE status = 'MISMATCH'
      UNION
      SELECT i2.id, j2.date
      FROM "CrawlJob" j2
      JOIN "Instrument" i2 ON i2."insCode" = j2."insCode"
      WHERE j2.kind = 'TICKS' AND j2.status = 'FAILED' AND j2.date IS NOT NULL
    ) bad
    JOIN "Instrument" i ON i.id = bad."instrumentId"
    JOIN "DailyBar" d ON d."instrumentId" = i.id AND d.date = bad.date
    LEFT JOIN "QualityReport" q ON q."instrumentId" = i.id AND q.date = bad.date
    LEFT JOIN "RawFile" r ON r.kind = 'TICKS' AND r."insCode" = i."insCode" AND r.date = bad.date
    LEFT JOIN "CrawlJob" j ON j.kind = 'TICKS' AND j."insCode" = i."insCode" AND j.date = bad.date
    WHERE (${scope.from ?? null}::date IS NULL OR bad.date::date >= ${scope.from ?? null}::date)
      AND (${scope.to ?? null}::date IS NULL OR bad.date::date <= ${scope.to ?? null}::date)
    ORDER BY bad.date, i."insCode"
  `;
  return rows.map((row) => ({
    instrumentId: row.instrumentId,
    insCode: row.insCode,
    yyyymmdd: formatYyyymmdd(row.day),
    storedTicks: row.storedTicks ?? 0,
    dailyTradeCount: row.dailyTradeCount,
    rawHttpStatus: row.rawHttpStatus,
    jobId: row.jobId,
  }));
}

async function main(): Promise<void> {
  const flags = parseFlags(["repair", ...process.argv.slice(2)]);
  const config = env();
  if (!flags.ignoreMarketHours && isTehranMarketHours()) {
    throw new Error(
      "Tehran market hours 09:00–12:30; run the repair outside them (docs/00 rule 3)",
    );
  }
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);

  const pool = openPool(config.DATABASE_URL);
  const fetch = createFetcher({
    timeoutMs: config.REQUEST_TIMEOUT_MS,
    delayMs: config.REQUEST_DELAY_MS,
  });

  const targets = await loadTargets({ from: flags.from, to: flags.to });
  const slice = flags.limit ? targets.slice(0, flags.limit) : targets;
  log(
    `repair start: ${slice.length} of ${targets.length} contract-days` +
      ` from ${flags.from ?? "the beginning"} to ${flags.to ?? "the latest"}` +
      `${flags.dryRun ? " (dry run: fetch and compare only)" : ""}`,
  );

  const totals = {
    improved: 0,
    restored: 0,
    kept: 0,
    noAnswer: 0,
    unparseable: 0,
  };
  let consecutiveNoAnswer = 0;

  try {
    for (const target of slice) {
      const label = `${target.insCode}/${target.yyyymmdd}`;
      const fetched = await fetch(
        tradeHistoryUrl(
          target.insCode,
          target.yyyymmdd,
          config.TSETMC_BASE_URL,
        ),
      );
      if (fetched.kind === "blocked") {
        log(
          `BLOCKED at ${label}: HTTP ${fetched.status}. Stop, tell the course mentor; ` +
            "do not retry aggressively and never use proxies (docs/00 rule 3).",
        );
        process.exitCode = 2;
        break;
      }
      if (fetched.status !== 200 || fetched.kind !== "ok") {
        totals.noAnswer += 1;
        consecutiveNoAnswer += 1;
        log(`${label} no-answer http=${fetched.status}; kept as it was`);
        if (consecutiveNoAnswer >= 20) {
          log(
            "20 consecutive non-answers: the site looks down. Stopping; rerun later.",
          );
          break;
        }
        continue;
      }
      consecutiveNoAnswer = 0;

      let cleaned;
      try {
        cleaned = cleanTradeHistory(fetched.body, target.yyyymmdd);
      } catch (error) {
        totals.unparseable += 1;
        log(
          `${label} unparseable answer: ${error instanceof Error ? error.message : String(error)}; kept`,
        );
        continue;
      }

      const newTicks = cleaned.ticks.length;
      const improves = newTicks > target.storedTicks;
      const restoresRaw =
        newTicks === target.storedTicks &&
        target.storedTicks > 0 &&
        target.rawHttpStatus !== 200;
      const emptyButHonest =
        newTicks === 0 && (target.dailyTradeCount ?? 0) === 0;
      if (!improves && !restoresRaw && !emptyButHonest) {
        totals.kept += 1;
        log(
          `${label} kept: answer has ${newTicks} ticks, stored has ${target.storedTicks}` +
            ` (daily ${target.dailyTradeCount ?? "?"})`,
        );
        continue;
      }

      if (flags.dryRun) {
        if (improves) totals.improved += 1;
        else totals.restored += 1;
        log(
          `${label} dry-run: would store ${newTicks} ticks (stored ${target.storedTicks})`,
        );
        continue;
      }

      // Better answer: store it exactly as received, then rebuild the day from it in one
      // transaction (the cleaner's usual delete-then-COPY), so ticks and report stay in step.
      const stored = writeGzipAtomic(
        config.RAW_DATA_DIR,
        ticksRelative(target.insCode, target.yyyymmdd),
        Buffer.from(fetched.body),
      );
      const date = yyyymmddToUtcDate(target.yyyymmdd);
      await prisma.rawFile.upsert({
        where: {
          kind_insCode_date: { kind: "TICKS", insCode: target.insCode, date },
        },
        create: {
          kind: "TICKS",
          insCode: target.insCode,
          date,
          path: stored.relativePath,
          bytes: stored.bytes,
          sha256: stored.sha256,
          httpStatus: 200,
        },
        update: {
          path: stored.relativePath,
          bytes: stored.bytes,
          sha256: stored.sha256,
          httpStatus: 200,
          fetchedAt: new Date(),
        },
      });
      await cleanTicks({
        prisma,
        pool,
        rawRoot: config.RAW_DATA_DIR,
        insCode: target.insCode,
        from: target.yyyymmdd,
        to: target.yyyymmdd,
        dryRun: false,
      });
      if (target.jobId !== null) await completeJob(prisma, target.jobId, 200);

      const report = await prisma.qualityReport.findUnique({
        where: {
          instrumentId_date: { instrumentId: target.instrumentId, date },
        },
        select: { status: true },
      });
      if (improves) totals.improved += 1;
      else totals.restored += 1;
      log(
        `${label} ${improves ? "improved" : "restored-raw"}: ` +
          `${target.storedTicks} -> ${newTicks} ticks, status=${report?.status ?? "?"}`,
      );
    }
  } finally {
    await pool.end();
    await prisma.$disconnect();
  }

  log(`repair done: ${JSON.stringify(totals)}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
