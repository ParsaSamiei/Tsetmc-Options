import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  POSTGRES_USER: z.string().default("postgres"),
  POSTGRES_PASSWORD: z.string().default("postgres"),
  POSTGRES_DB: z.string().default("tsetmc"),
  RAW_DATA_DIR: z.string().default("./data/raw"),
  MIN_FREE_DISK_GB: z.coerce.number().positive().default(10),
  TSETMC_BASE_URL: z.string().default("https://cdn.tsetmc.com"),
  // Rate ceiling measured live on 2026-11-12 (owner sign-off to raise the old 500 ms floor):
  // 8 req/s sustained for 60 s with zero 403/429/captcha — see docs/api-findings.md.
  // Floor 125 ms = that tested 8 req/s ceiling; default 167 ms = 6 req/s, one step below it.
  REQUEST_DELAY_MS: z.coerce.number().int().min(125).default(167),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  // First-attempt budget. Observed hangs are server stalls (350 of 363 timeouts on attempt 1,
  // 2026-11-12 log); retries almost never hang again, so they keep the full REQUEST_TIMEOUT_MS
  // above — large tick files that legitimately take 10–20 s still land on the second attempt.
  REQUEST_TIMEOUT_FIRST_MS: z.coerce.number().int().positive().default(3000),
  MAX_ATTEMPTS: z.coerce.number().int().positive().default(6),
  CRAWL_START_DATE: z.string().default("2023-03-21"),
  CRAWL_SCHEDULE: z.string().default("22:00-07:00,13:00-18:00"),
  CRAWL_LOG_DIR: z.string().default("./data/logs"),
  EXPORT_DIR: z.string().default("./data/exports"),
  WORKER_INTERVAL_MS: z.coerce.number().int().min(500).default(3000),
  NEXT_PUBLIC_APP_NAME: z.string().default("tsetmc-options"),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(
  source: Record<string, string | undefined> = process.env,
): Env {
  return envSchema.parse(source);
}

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    cached = loadEnv();
  }
  return cached;
}
