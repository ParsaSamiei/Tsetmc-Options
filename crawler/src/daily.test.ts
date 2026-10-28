import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { dailyRelative, writeGzipAtomic } from "./rawStore";
import { processDaily } from "./daily";

describe("processDaily", () => {
  it("offline dry-run reads the ضهرم fixture without a database", async () => {
    const result = await processDaily({
      prisma: {} as PrismaClient,
      rawRoot: "/tmp",
      insCode: "637801642303120",
      offline: true,
      dryRun: true,
      baseUrl: "https://cdn.tsetmc.com",
    });
    expect(result.kind).toBe("DRY");
    expect(result.bars).toBe(59);
    expect(result.withTrades).toBe(50);
  });

  it("skips unknown contracts when offline", async () => {
    const result = await processDaily({
      prisma: {} as PrismaClient,
      rawRoot: "/tmp",
      insCode: "0",
      offline: true,
      dryRun: true,
      baseUrl: "https://cdn.tsetmc.com",
    });
    expect(result.kind).toBe("SKIPPED_NO_RAW");
  });

  it("online, a stored raw is not a substitute for a fetch", async () => {
    const rawRoot = mkdtempSync(path.join(tmpdir(), "tsetmc-daily-"));
    try {
      // an empty series on disk: if the job read this, the refresh would look done and add nothing
      writeGzipAtomic(rawRoot, dailyRelative("1"), Buffer.from("[]"));
      const fresh = readFileSync(
        path.join(
          process.cwd(),
          "fixtures/raw/daily-list-option-zharom-0.json",
        ),
        "utf8",
      );
      let calls = 0;
      const result = await processDaily({
        prisma: {} as PrismaClient,
        rawRoot,
        insCode: "1",
        offline: false,
        dryRun: true,
        baseUrl: "https://cdn.tsetmc.com",
        fetch: async () => {
          calls += 1;
          return { status: 200, body: fresh, kind: "ok" };
        },
      });
      expect(calls).toBe(1);
      expect(result.kind).toBe("DRY");
      expect(result.bars).toBe(59);
      expect(result.withTrades).toBe(50);
    } finally {
      rmSync(rawRoot, { recursive: true, force: true });
    }
  });
});
