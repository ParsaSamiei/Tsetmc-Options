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
  try {
    parseTradeHistory(body.toString("utf8"));
    return true;
  } catch {
    return false;
  }
}
