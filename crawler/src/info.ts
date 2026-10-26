import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { PrismaClient } from "@prisma/client";
import { parseInstrumentInfo, parseOptionMarketWatch } from "@/lib/parse";
import { instrumentInfoUrl, optionMarketWatchUrl } from "@/lib/tsetmc";
import type { FetchFn } from "./http";
import {
  infoRelative,
  rawExists,
  readGzip,
  watchRelative,
  writeGzipAtomic,
} from "./rawStore";
import {
  applyInstrumentInfo,
  linkInstruments,
  upsertWatchUnderlyings,
} from "./registry";

const KNOWN_INFO: Record<string, string> = {
  "637801642303120": "instrument-info-option-zharom.json",
  "3601271742898640": "instrument-info-option-tharom.json",
  "7745894403636165": "instrument-info-stock-shepna.json",
  "17914401175772326": "instrument-info-etf-ahrom.json",
};

function fixtureInfoBody(insCode: string): string | null {
  const name = KNOWN_INFO[insCode];
  if (!name) return null;
  const file = path.join(process.cwd(), "fixtures/raw", name);
  if (!existsSync(file)) return null;
  return readFileSync(file, "utf8");
}

function loadInfoBody(rawRoot: string, insCode: string): string | null {
  if (rawExists(rawRoot, infoRelative(insCode))) {
    return readGzip(rawRoot, infoRelative(insCode).join("/")).toString("utf8");
  }
  return fixtureInfoBody(insCode);
}

export async function processInfo(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  insCode: string;
  offline: boolean;
  dryRun: boolean;
  fetch?: FetchFn;
  baseUrl: string;
}): Promise<{ kind: string; httpStatus: number }> {
  let body = loadInfoBody(opts.rawRoot, opts.insCode);
  let httpStatus = body ? 200 : 0;
  if (!body) {
    if (opts.offline) {
      return { kind: "SKIPPED_NO_RAW", httpStatus: 0 };
    }
    if (!opts.fetch) throw new Error("fetch missing");
    const fetched = await opts.fetch(
      instrumentInfoUrl(opts.insCode, opts.baseUrl),
    );
    httpStatus = fetched.status;
    if (fetched.kind !== "ok") {
      throw Object.assign(
        new Error(`info ${opts.insCode} HTTP ${fetched.status}`),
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
      infoRelative(opts.insCode),
      Buffer.from(body),
    );
    await opts.prisma.rawFile.upsert({
      where: {
        kind_insCode_date: {
          kind: "INSTRUMENT_INFO",
          insCode: opts.insCode,
          date: new Date(Date.UTC(1970, 0, 1)),
        },
      },
      create: {
        kind: "INSTRUMENT_INFO",
        insCode: opts.insCode,
        date: new Date(Date.UTC(1970, 0, 1)),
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
    const kind = await applyInstrumentInfo(
      opts.prisma,
      parseInstrumentInfo(body),
    );
    return { kind, httpStatus };
  }
  return { kind: "DRY", httpStatus };
}

export function loadWatchBody(rawRoot: string): string | null {
  if (rawExists(rawRoot, watchRelative())) {
    return readGzip(rawRoot, watchRelative().join("/")).toString("utf8");
  }
  const gz = path.join(
    process.cwd(),
    "fixtures/raw/option-market-watch-1.json.gz",
  );
  if (existsSync(gz)) return gunzipSync(readFileSync(gz)).toString("utf8");
  const json = path.join(
    process.cwd(),
    "fixtures/raw/option-market-watch-1.json",
  );
  if (existsSync(json)) return readFileSync(json, "utf8");
  return null;
}

export async function ingestWatch(opts: {
  prisma: PrismaClient;
  rawRoot: string;
  offline: boolean;
  fetch?: FetchFn;
  baseUrl: string;
}): Promise<{ underlyings: number; linked: number; unlinked: number }> {
  let body = loadWatchBody(opts.rawRoot);
  if (!body) {
    if (opts.offline) throw new Error("no option-watch fixture");
    if (!opts.fetch) throw new Error("fetch missing");
    const fetched = await opts.fetch(optionMarketWatchUrl("1", opts.baseUrl));
    if (fetched.kind !== "ok") {
      throw new Error(`watch HTTP ${fetched.status}`);
    }
    body = fetched.body;
  }
  writeGzipAtomic(opts.rawRoot, watchRelative(), Buffer.from(body));
  const rows = parseOptionMarketWatch(body);
  const underlyings = await upsertWatchUnderlyings(opts.prisma, rows);
  const link = await linkInstruments(opts.prisma, rows);
  return { underlyings, ...link };
}
