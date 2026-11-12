import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

/**
 * Crawler/API tests never touch the crawl database: they run against `tsetmc_test` on the same
 * Postgres server, recreated from `prisma/migrations` (docs/09).
 */
const MIGRATIONS_DIR = path.join(process.cwd(), "prisma/migrations");

/**
 * Apply every migration in name order, mirroring `prisma migrate deploy`, so the test schema
 * tracks the real one (a hardcoded single file would silently miss later migrations).
 */
function migrationsSql(): string {
  return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) =>
      readFileSync(path.join(MIGRATIONS_DIR, name, "migration.sql"), "utf8"),
    )
    .join("\n");
}

function readEnvValue(key: string): string | undefined {
  const fromProcess = process.env[key];
  if (fromProcess) return fromProcess;
  try {
    const text = readFileSync(path.join(process.cwd(), ".env"), "utf8");
    const match = new RegExp(`^${key}=(.*)$`, "m").exec(text);
    return match?.[1]?.trim();
  } catch {
    return undefined;
  }
}

export function adminUrl(): string {
  return readEnvValue("DATABASE_URL") ?? "";
}

export function testDbName(): string {
  // vitest runs test files in parallel workers; each worker needs its own database,
  // otherwise two files recreating the schema collide.
  const worker =
    process.env.VITEST_WORKER_ID ?? process.env.TEST_WORKER ?? "main";
  return readEnvValue("TEST_DATABASE_NAME") ?? `tsetmc_test_${worker}`;
}

function withDatabase(url: string, database: string): string {
  const [base] = url.split("?");
  const withoutDb = base.replace(/\/[^/]+$/, `/${database}`);
  const query = url.includes("?") ? `?${url.split("?")[1]}` : "";
  return `${withoutDb}${query}`;
}

export type TestDatabase = {
  url: string;
  prisma: PrismaClient;
  reset: () => Promise<void>;
  close: () => Promise<void>;
};

export async function databaseAvailable(): Promise<boolean> {
  const url = adminUrl();
  if (!url) return false;
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query("select 1");
    return true;
  } catch {
    return false;
  } finally {
    await pool.end();
  }
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const url = adminUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  const database = testDbName();
  const admin = new Pool({ connectionString: url, max: 1 });
  try {
    const exists = await admin.query(
      "select 1 from pg_database where datname = $1",
      [database],
    );
    if (exists.rowCount === 0) {
      // identifiers cannot be bound; the name is ours, not user input.
      await admin.query(`CREATE DATABASE ${JSON.stringify(database)}`);
    }
  } finally {
    await admin.end();
  }

  const testUrl = withDatabase(url, database);
  const migration = migrationsSql();
  const boot = new Pool({ connectionString: testUrl, max: 1 });
  try {
    await boot.query("DROP SCHEMA IF EXISTS public CASCADE");
    await boot.query("CREATE SCHEMA public");
    await boot.query(migration);
  } finally {
    await boot.end();
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  return {
    url: testUrl,
    prisma,
    reset: async () => {
      await prisma.$transaction([
        prisma.$executeRawUnsafe(
          `TRUNCATE TABLE "Tick", "Candle", "QualityReport", "RawFile", "CrawlJob", "CrawlControl", "DailyBar", "Instrument", "Underlying" RESTART IDENTITY CASCADE`,
        ),
      ]);
    },
    close: async () => {
      await prisma.$disconnect();
    },
  };
}
