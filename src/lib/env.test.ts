import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";

const base = {
  DATABASE_URL:
    "postgresql://postgres:postgres@localhost:5432/tsetmc?schema=public",
};

describe("loadEnv", () => {
  it("applies crawler defaults", () => {
    const env = loadEnv(base);
    expect(env.REQUEST_DELAY_MS).toBe(167);
    expect(env.MIN_FREE_DISK_GB).toBe(10);
    expect(env.TSETMC_BASE_URL).toBe("https://cdn.tsetmc.com");
  });

  it("rejects request delay below the measured 125 ms floor (8 req/s)", () => {
    expect(() => loadEnv({ ...base, REQUEST_DELAY_MS: "100" })).toThrow();
    expect(loadEnv({ ...base, REQUEST_DELAY_MS: "125" }).REQUEST_DELAY_MS).toBe(
      125,
    );
  });
});
