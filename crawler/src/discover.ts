import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { PrismaClient } from "@prisma/client";
import { yyyymmddToUtcDate } from "@/lib/dates";
import { isOptionCandidate, parseInstrumentsHistoryInDay } from "@/lib/parse";
import { instrumentsHistoryInDayUrl } from "@/lib/tsetmc";
import type { FetchFn } from "./http";
import {
  discoverRelative,
  rawExists,
  readGzip,
  writeGzipAtomic,
} from "./rawStore";
import {
  upsertFromDiscoverRow,
  upsertUnderlyingsFromDiscover,
} from "./registry";
import { enqueueInfoJobs } from "@/lib/queue";

export function fixtureDiscoverPath(yyyymmdd: string): string {
  return path.join(
    process.cwd(),
    "fixtures/raw",
    `instruments-history-in-day-${yyyymmdd}.json.gz`,
  );
}

function loadOfflineBody(rawRoot: string, yyyymmdd: string): string | null {
  if (rawExists(rawRoot, discoverRelative(yyyymmdd))) {
    return readGzip(rawRoot, discoverRelative(yyyymmdd).join("/")).toString(
      "utf8",
    );
  }
  const fixture = fixtureDiscoverPath(yyyymmdd);
  if (existsSync(fixture)) {
    const name = fixture.endsWith(".gz")
      ? gunzipSync(readFileSync(fixture))
      : readFileSync(fixture);
    return name.toString("utf8");
  }
  const json = fixture.replace(/\.gz$/, "");
  if (existsSync(json)) return readFileSync(json, "utf8");
  return null;
}

export async function processDiscoverDay(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  yyyymmdd: string;
  offline: boolean;
  dryRun: boolean;
  fetch?: FetchFn;
  baseUrl: string;
}): Promise<{
  seen: number;
  candidates: number;
  classified: number;
  skipped: number;
  httpStatus: number;
}> {
  let body = loadOfflineBody(opts.rawRoot, opts.yyyymmdd);
  let httpStatus = body ? 200 : 0;
  if (!body) {
    if (opts.offline) {
      throw new Error(`no raw discover file for ${opts.yyyymmdd}`);
    }
    if (!opts.fetch) throw new Error("fetch missing");
    const fetched = await opts.fetch(
      instrumentsHistoryInDayUrl(opts.yyyymmdd, opts.baseUrl),
    );
    httpStatus = fetched.status;
    if (fetched.kind !== "ok") {
      throw Object.assign(
        new Error(`discover ${opts.yyyymmdd} HTTP ${fetched.status}`),
        {
          httpStatus,
          kind: fetched.kind,
          body: fetched.body,
        },
      );
    }
    body = fetched.body;
  }

  if (!opts.dryRun) {
    const stored = writeGzipAtomic(
      opts.rawRoot,
      discoverRelative(opts.yyyymmdd),
      Buffer.from(body),
    );
    await opts.prisma.rawFile.upsert({
      where: {
        kind_insCode_date: {
          kind: "DISCOVER_DAY",
          insCode: "-",
          date: yyyymmddToUtcDate(opts.yyyymmdd),
        },
      },
      create: {
        kind: "DISCOVER_DAY",
        insCode: "-",
        date: yyyymmddToUtcDate(opts.yyyymmdd),
        path: stored.relativePath,
        bytes: stored.bytes,
        sha256: stored.sha256,
        httpStatus,
      },
      update: {
        path: stored.relativePath,
        bytes: stored.bytes,
        sha256: stored.sha256,
        httpStatus,
      },
    });
  }

  const rows = parseInstrumentsHistoryInDay(body);
  const candidates = rows.filter(isOptionCandidate);
  let classified = 0;
  let skipped = 0;
  if (!opts.dryRun) {
    await upsertUnderlyingsFromDiscover(opts.prisma, rows);
    for (const row of candidates) {
      const kind = await upsertFromDiscoverRow(opts.prisma, row, opts.yyyymmdd);
      if (kind === "SKIP") skipped += 1;
      else classified += 1;
    }
    await enqueueInfoJobs(
      opts.prisma,
      candidates.map((row) => row.insCode),
    );
  } else {
    classified = candidates.filter(
      (row) => row.name.startsWith("اختيارخ") || row.name.startsWith("اختيارف"),
    ).length;
    skipped = candidates.length - classified;
  }

  return {
    seen: rows.length,
    candidates: candidates.length,
    classified,
    skipped,
    httpStatus,
  };
}
