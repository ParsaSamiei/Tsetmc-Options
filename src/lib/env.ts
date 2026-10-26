import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  POSTGRES_USER: z.string().default("postgres"),
  POSTGRES_PASSWORD: z.string().default("postgres"),
  POSTGRES_DB: z.string().default("tsetmc"),
  RAW_DATA_DIR: z.string().default("./data/raw"),
  MIN_FREE_DISK_GB: z.coerce.number().positive().default(10),
  TSETMC_BASE_URL: z.string().default("https://cdn.tsetmc.com"),
  REQUEST_DELAY_MS: z.coerce.number().int().min(500).default(500),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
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
