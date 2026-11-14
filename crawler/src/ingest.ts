import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import type { Pool } from "pg";
import { TIMEFRAMES } from "@/lib/candles";
import { yyyymmddToUtcDate } from "@/lib/dates";
import { buildCandles, type CandleSummary } from "./candles";
import { cleanTicks, type CleanSummary } from "./clean";
import { processDaily } from "./daily";
import { processDiscoverDay } from "./discover";
import { ingestWatch, processInfo } from "./info";
import { rawExists, readGzip, ticksRelative, watchRelative } from "./rawStore";
import { linkInstruments } from "./registry";

/**
 * Rebuild every derived table from the raw gzip store, with no network (docs/00 constraint 2:
 * "Every derived table … must be rebuildable from the raw files without touching the network").
 * This is the disaster-recovery path for an empty or lost database: the raw files are the source
 * of truth, and the online fetch processors already know how to read them back via `offline: true`.
 *
 * Order matters. Discover/info/daily recreate the instruments, underlyings and daily bars (and
 * their own RawFile rows). The tick cleaner reads tick files *through the RawFile index*, not from
 * disk, and the online tick fetcher is the only thing that normally writes that index — so after a
 * wipe the index must be rebuilt from the files on disk before `clean` can see them. Candles come
 * last, from the freshly cleaned ticks. Every step upserts or delete-and-rewrites, so a rerun is
 * harmless.
 */
export type IngestSummary = {
  discover: number;
  watch: { underlyings: number; linked: number; unlinked: number } | null;
  info: number;
  infoSkipped: number;
  daily: number;
  dailySkipped: number;
  tickFiles: number;
  /** tick files kept on disk that are not a JSON response (a failed fetch body); indexed httpStatus 0 */
  tickFilesNonJson: number;
  link: { linked: number; unlinked: number };
  clean: CleanSummary;
  candles: CandleSummary[];
};

export type IngestProgress = (
  stage: string,
  done: number,
  total: number,
) => void;

function gzNames(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json.gz"))
    .sort();
}

function stem(name: string): string {
  return name.replace(/\.json\.gz$/, "");
}

/** The discover days that actually have a raw file, oldest first. */
export function discoverDays(rawRoot: string): string[] {
  return gzNames(path.join(rawRoot, "discover")).map(stem);
}

export function infoCodes(rawRoot: string): string[] {
  return gzNames(path.join(rawRoot, "info")).map(stem);
}

export function dailyCodes(rawRoot: string): string[] {
  return gzNames(path.join(rawRoot, "daily")).map(stem);
}

/** Every (contract, day) tick file on disk, walked from the `ticks/<insCode>/<yyyymmdd>.json.gz` tree. */
export function tickDays(
  rawRoot: string,
): { insCode: string; yyyymmdd: string }[] {
  const root = path.join(rawRoot, "ticks");
  if (!existsSync(root)) return [];
  const out: { insCode: string; yyyymmdd: string }[] = [];
  for (const insCode of readdirSync(root).sort()) {
    const dir = path.join(root, insCode);
    if (!statSync(dir).isDirectory()) continue;
    for (const name of gzNames(dir)) {
      out.push({ insCode, yyyymmdd: stem(name) });
    }
  }
  return out;
}

/**
 * Recreate the TICKS RawFile index from the files on disk, mirroring what `processTicksDay` stores
 * after a successful fetch. A file that is not a JSON object is a kept failure body (raw is sacred,
 * so it stays on disk) and is indexed `httpStatus: 0` so the cleaner skips it instead of parsing a
 * timeout message as trades.
 */
async function indexTickFiles(
  prisma: PrismaClient,
  rawRoot: string,
  days: { insCode: string; yyyymmdd: string }[],
  dryRun: boolean,
  onProgress?: IngestProgress,
): Promise<{ indexed: number; nonJson: number }> {
  let indexed = 0;
  let nonJson = 0;
  for (const { insCode, yyyymmdd } of days) {
    const relative = ticksRelative(insCode, yyyymmdd).join("/");
    if (!dryRun) {
      const body = readGzip(rawRoot, relative);
      const isJson = body.toString("utf8").trimStart().startsWith("{");
      const httpStatus = isJson ? 200 : 0;
      if (!isJson) nonJson += 1;
      const date = yyyymmddToUtcDate(yyyymmdd);
      await prisma.rawFile.upsert({
        where: { kind_insCode_date: { kind: "TICKS", insCode, date } },
        create: {
          kind: "TICKS",
          insCode,
          date,
          path: relative,
          bytes: body.length,
          sha256: createHash("sha256").update(body).digest("hex"),
          httpStatus,
        },
        update: {
          path: relative,
          bytes: body.length,
          sha256: createHash("sha256").update(body).digest("hex"),
          httpStatus,
          fetchedAt: new Date(),
        },
      });
    }
    indexed += 1;
    onProgress?.("ticks", indexed, days.length);
  }
  return { indexed, nonJson };
}

export async function ingestRaw(opts: {
  prisma: PrismaClient;
  pool: Pool;
  rawRoot: string;
  dryRun: boolean;
  onProgress?: IngestProgress;
}): Promise<IngestSummary> {
  const { prisma, pool, rawRoot, dryRun, onProgress } = opts;
  // Offline processors read the raw store; fetch/baseUrl are never used when a file is present.
  const baseUrl = "";

  const days = discoverDays(rawRoot);
  let discover = 0;
  for (const yyyymmdd of days) {
    await processDiscoverDay({
      prisma,
      rawRoot,
      yyyymmdd,
      offline: true,
      dryRun,
      baseUrl,
    });
    discover += 1;
    onProgress?.("discover", discover, days.length);
  }

  let watch: IngestSummary["watch"] = null;
  if (!dryRun && rawExists(rawRoot, watchRelative())) {
    watch = await ingestWatch({ prisma, rawRoot, offline: true, baseUrl });
  }

  const codes = infoCodes(rawRoot);
  let info = 0;
  let infoSkipped = 0;
  for (const insCode of codes) {
    const result = await processInfo({
      prisma,
      rawRoot,
      insCode,
      offline: true,
      dryRun,
      baseUrl,
    });
    if (result.kind === "SKIPPED_NO_RAW") infoSkipped += 1;
    else info += 1;
    onProgress?.("info", info + infoSkipped, codes.length);
  }

  const dailyIns = dailyCodes(rawRoot);
  let daily = 0;
  let dailySkipped = 0;
  for (const insCode of dailyIns) {
    const result = await processDaily({
      prisma,
      rawRoot,
      insCode,
      offline: true,
      dryRun,
      baseUrl,
    });
    if (result.kind === "SKIPPED_NO_RAW") dailySkipped += 1;
    else daily += 1;
    onProgress?.("daily", daily + dailySkipped, dailyIns.length);
  }

  const tickInventory = tickDays(rawRoot);
  const { indexed: tickFiles, nonJson: tickFilesNonJson } =
    await indexTickFiles(prisma, rawRoot, tickInventory, dryRun, onProgress);

  const link = dryRun
    ? { linked: 0, unlinked: 0 }
    : await linkInstruments(prisma, [], { onlyUnlinked: true });

  const clean = await cleanTicks({ prisma, pool, rawRoot, dryRun });

  const candles: CandleSummary[] = [];
  for (const timeframe of TIMEFRAMES) {
    candles.push(await buildCandles(prisma, { timeframe, dryRun }));
    onProgress?.("candles", candles.length, TIMEFRAMES.length);
  }

  return {
    discover,
    watch,
    info,
    infoSkipped,
    daily,
    dailySkipped,
    tickFiles,
    tickFilesNonJson,
    link,
    clean,
    candles,
  };
}
