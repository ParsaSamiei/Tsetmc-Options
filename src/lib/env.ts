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
  // 2026-11-12 log), so the first attempt aborts early. Retries get their own short budget below
  // (REQUEST_TIMEOUT_RETRY_MS); the uniform REQUEST_TIMEOUT_MS is only for one-shot commands.
  REQUEST_TIMEOUT_FIRST_MS: z.coerce.number().int().positive().default(3000),
  // Retry budget. Large tick files are fast (13,181 sampled: p99 459 ms, 0.02% over 5 s), while
  // 20 s retry timeouts ate ~90% of the crawl's wall-clock. A short retry budget aborts server
  // stalls early; a genuinely slow file simply retries. One-shot commands keep REQUEST_TIMEOUT_MS.
  REQUEST_TIMEOUT_RETRY_MS: z.coerce.number().int().positive().default(5000),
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
