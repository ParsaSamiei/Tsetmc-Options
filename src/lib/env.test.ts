import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";

const base = {
  DATABASE_URL:
    "postgresql://postgres:postgres@localhost:5432/tsetmc?schema=public",
};

describe("loadEnv", () => {
  it("applies crawler defaults", () => {
    const env = loadEnv(base);
    expect(env.REQUEST_DELAY_MS).toBe(500);
    expect(env.MIN_FREE_DISK_GB).toBe(10);
    expect(env.TSETMC_BASE_URL).toBe("https://cdn.tsetmc.com");
  });

  it("rejects request delay below 500 ms", () => {
    expect(() => loadEnv({ ...base, REQUEST_DELAY_MS: "100" })).toThrow();
  });
});
