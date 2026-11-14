import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { rawExists, readGzip, ticksRelative } from "./rawStore";
import { processTicksDay } from "./ticks";

const INS = "14847193957268004";
const DAY = "20260829";
const BASE = "https://cdn.tsetmc.com";

function tempRoot(): string {
  return mkdtempSync(path.join(tmpdir(), "tsetmc-ticks-"));
}

describe("processTicksDay raw storage", () => {
  it("a transport failure (status 0) retries without writing any raw", async () => {
    const rawRoot = tempRoot();
    try {
      const upsert = vi.fn(async () => ({}));
      const prisma = { rawFile: { upsert } } as unknown as PrismaClient;
      await expect(
        processTicksDay({
          prisma,
          rawRoot,
          insCode: INS,
          yyyymmdd: DAY,
          dryRun: false,
          baseUrl: BASE,
          fetch: async () => ({
            status: 0,
            body: "The operation was aborted due to timeout",
            kind: "retryable",
          }),
        }),
      ).rejects.toMatchObject({
        name: "CrawlError",
        kind: "retryable",
        httpStatus: 0,
      });
      // the error text must never reach the raw store or its index
      expect(upsert).not.toHaveBeenCalled();
      expect(rawExists(rawRoot, ticksRelative(INS, DAY))).toBe(false);
    } finally {
      rmSync(rawRoot, { recursive: true, force: true });
    }
  });

  it("a real error response (empty 500) is still kept unchanged, then retried", async () => {
    const rawRoot = tempRoot();
    try {
      const upsert = vi.fn(async () => ({}));
      const prisma = { rawFile: { upsert } } as unknown as PrismaClient;
      await expect(
        processTicksDay({
          prisma,
          rawRoot,
          insCode: INS,
          yyyymmdd: DAY,
          dryRun: false,
          baseUrl: BASE,
          fetch: async () => ({ status: 500, body: "", kind: "retryable" }),
        }),
      ).rejects.toMatchObject({
        name: "CrawlError",
        kind: "retryable",
        httpStatus: 500,
      });
      expect(rawExists(rawRoot, ticksRelative(INS, DAY))).toBe(true);
      expect(
        readGzip(rawRoot, ticksRelative(INS, DAY).join("/")).toString("utf8"),
      ).toBe("");
      expect(upsert).toHaveBeenCalledOnce();
    } finally {
      rmSync(rawRoot, { recursive: true, force: true });
    }
  });

  it("a 200 body is stored and parsed into a trade count", async () => {
    const rawRoot = tempRoot();
    try {
      const body = readFileSync(
        path.join(process.cwd(), "fixtures/raw/ticks-zharom-20261017.json"),
        "utf8",
      );
      const upsert = vi.fn(async () => ({}));
      const prisma = { rawFile: { upsert } } as unknown as PrismaClient;
      const result = await processTicksDay({
        prisma,
        rawRoot,
        insCode: INS,
        yyyymmdd: DAY,
        dryRun: false,
        baseUrl: BASE,
        fetch: async () => ({ status: 200, body, kind: "ok" }),
      });
      expect(result.httpStatus).toBe(200);
      expect(result.trades).toBeGreaterThan(0);
      expect(rawExists(rawRoot, ticksRelative(INS, DAY))).toBe(true);
      expect(upsert).toHaveBeenCalledOnce();
    } finally {
      rmSync(rawRoot, { recursive: true, force: true });
    }
  });
});
