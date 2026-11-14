import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { yyyymmddToUtcDate } from "@/lib/dates";
import { parseTradeHistory } from "@/lib/parse";
import { tradeHistoryUrl } from "@/lib/tsetmc";
import { CrawlError } from "./errors";
import type { FetchFn } from "./http";
import {
  rawExists,
  readGzip,
  ticksRelative,
  writeGzipAtomic,
} from "./rawStore";

export type TicksResult = {
  httpStatus: number;
  bytes: number;
  trades: number;
  /** stored raw file, relative to RAW_DATA_DIR */
  path: string;
};

/**
 * Fetch one (contract, day) of trade history.
 *
 * The body is stored exactly as received BEFORE any status or shape check — including the
 * empty 500 this endpoint is known to return occasionally (docs/03 rule 2, docs/api-findings).
 * Validation happens afterwards and only decides what the job does next.
 */
export async function processTicksDay(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  insCode: string;
  yyyymmdd: string;
  dryRun: boolean;
  fetch: FetchFn;
  baseUrl: string;
}): Promise<TicksResult> {
  const fetched = await opts.fetch(
    tradeHistoryUrl(opts.insCode, opts.yyyymmdd, opts.baseUrl),
  );
  const relative = ticksRelative(opts.insCode, opts.yyyymmdd).join("/");

  if (opts.dryRun) {
    return {
      httpStatus: fetched.status,
      bytes: Buffer.byteLength(fetched.body),
      trades: 0,
      path: relative,
    };
  }

  // A transport failure (status 0) is not an HTTP response: the fetch threw before any server
  // body arrived, so `fetched.body` is just the JS error message. Storing it here polluted the
  // raw store with text like "The operation was aborted due to timeout" (2,029 files), which the
  // cleaner skips forever because it only reads httpStatus 200. Retry without persisting. Real
  // error responses (an empty 500, an HTML page) carry a status >= 100 and are still kept below.
  if (fetched.status === 0) {
    throw new CrawlError(
      "retryable",
      0,
      `ticks ${opts.insCode}/${opts.yyyymmdd} transport failure: ${fetched.body}`,
    );
  }

  const stored = writeGzipAtomic(
    opts.rawRoot,
    ticksRelative(opts.insCode, opts.yyyymmdd),
    Buffer.from(fetched.body),
  );
  const date = yyyymmddToUtcDate(opts.yyyymmdd);
  await opts.prisma.rawFile.upsert({
    where: {
      kind_insCode_date: { kind: "TICKS", insCode: opts.insCode, date },
    },
    create: {
      kind: "TICKS",
      insCode: opts.insCode,
      date,
      path: stored.relativePath,
      bytes: stored.bytes,
      sha256: stored.sha256,
      httpStatus: fetched.status,
    },
    update: {
      path: stored.relativePath,
      bytes: stored.bytes,
      sha256: stored.sha256,
      httpStatus: fetched.status,
      // The file on disk was replaced, so the row describes the bytes of this fetch. Leaving the
      // old timestamp made a re-crawl of a day invisible to the step that cleans what a run stored.
      fetchedAt: new Date(),
    },
  });

  if (fetched.kind !== "ok") {
    throw new CrawlError(
      fetched.kind,
      fetched.status,
      `ticks ${opts.insCode}/${opts.yyyymmdd} HTTP ${fetched.status} (raw kept at ${relative})`,
    );
  }

  let trades: number;
  try {
    trades = parseTradeHistory(fetched.body).length;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new CrawlError(
      "retryable",
      fetched.status,
      `ticks ${opts.insCode}/${opts.yyyymmdd} stored but unparseable: ${message}`,
    );
  }

  return {
    httpStatus: fetched.status,
    bytes: stored.bytes,
    trades,
    path: relative,
  };
}

/**
 * A stored tick file is usable when it came back 200, still matches its index hash, and parses.
 * That is what lets `crawl` skip work on resume without re-requesting (or trusting) a stale file.
 *
 * An empty file is only usable when the daily bar agrees there were no trades: the site has
 * answered `{"tradeHistory":[]}` for days its own daily list says traded (measured on 2026-10-24),
 * and asking the same URL again returned the full history. Resuming on that empty answer would
 * make the mismatch permanent.
 */
export async function tickFileIsUsable(
  prisma: PrismaClient,
  rawRoot: string,
  insCode: string,
  yyyymmdd: string,
): Promise<boolean> {
  const date = yyyymmddToUtcDate(yyyymmdd);
  const row = await prisma.rawFile.findUnique({
    where: { kind_insCode_date: { kind: "TICKS", insCode, date } },
  });
  if (!row || row.httpStatus !== 200) return false;
  const parts = ticksRelative(insCode, yyyymmdd);
  if (!rawExists(rawRoot, parts)) return false;
  const body = readGzip(rawRoot, parts.join("/"));
  if (createHash("sha256").update(body).digest("hex") !== row.sha256)
    return false;
  let trades: number;
  try {
    trades = parseTradeHistory(body.toString("utf8")).length;
  } catch {
    return false;
  }
  if (trades > 0) return true;
  const daily = await prisma.dailyBar.findFirst({
    where: { instrument: { insCode }, date },
    select: { tradeCount: true },
  });
  return (daily?.tradeCount ?? 0) === 0;
}
