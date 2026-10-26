import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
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
});
