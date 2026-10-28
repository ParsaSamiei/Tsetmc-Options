import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, expect, it, type TestContext } from "vitest";
import { yyyymmddToUtcDate } from "@/lib/dates";
import { ticksJobKey } from "@/lib/plan";
import { createFetcher } from "./http";
import { buildJobRunner } from "./runJob";
import {
  claimNextJob,
  enqueueTickJobs,
  requeueEmptyTickJobs,
} from "@/lib/queue";
import {
  createLoopContext,
  runPendingJobs,
  type JobLoopContext,
} from "./worker";
import {
  startMockServer,
  type MockResponse,
  type MockServer,
} from "./mockServer";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";

const INS_CODE = "637801642303120";
const DAY = "20261017";
const KEY = ticksJobKey(INS_CODE, DAY);
const TICK_PATH = `/api/Trade/GetTradeHistory/${INS_CODE}/${DAY}/false`;
const TICKS_BODY = readFileSync(
  path.join(process.cwd(), "fixtures/raw/ticks-zharom-20261017.json"),
  "utf8",
);

let db: TestDatabase | null = null;
const tempDirs: string[] = [];
const servers: MockServer[] = [];

beforeAll(async () => {
  if (await databaseAvailable()) db = await createTestDatabase();
});

afterAll(async () => {
  for (const server of servers) await server.close();
  await db?.close();
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

/** Each test gets its own raw+log directory so nothing leaks between runs. */
async function prepare(
  respond: (requestPath: string, seen: number) => MockResponse,
): Promise<{ rawRoot: string; ctx: JobLoopContext; requests: string[] }> {
  if (!db) throw new Error("no test database");
  const server = await startMockServer(respond);
  servers.push(server);
  const rawRoot = mkdtempSync(path.join(tmpdir(), "tsetmc-raw-"));
  tempDirs.push(rawRoot);

  await db.reset();
  await db.prisma.instrument.create({
    data: { insCode: INS_CODE, symbol: "ضهرم7054", optionType: "CALL" },
  });
  await enqueueTickJobs(db.prisma, [{ insCode: INS_CODE, yyyymmdd: DAY }]);

  const kinds = ["TICKS" as const];
  const ctx = createLoopContext({
    prisma: db.prisma,
    rawRoot,
    logDir: path.join(rawRoot, "logs"),
    kinds,
    maxAttempts: 6,
    minFreeDiskGb: 0,
    quiet: true,
    runner: buildJobRunner({
      prisma: db.prisma,
      rawRoot,
      baseUrl: server.baseUrl,
      fetch: createFetcher({ timeoutMs: 5000, delayMs: 0 }),
      offline: false,
      dryRun: false,
    }),
  });
  return { rawRoot, ctx, requests: server.requests };
}

function run(ctx: JobLoopContext, limit = 10) {
  if (!db) throw new Error("no test database");
  const prisma = db.prisma;
  return runPendingJobs(ctx, {
    claim: () => claimNextJob(prisma, ["TICKS"]),
    limit,
    ignoreMarketHours: true,
    schedule: [],
  });
}

it("crawls one (contract, day) of ticks into a raw gzip file and marks the job DONE", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { rawRoot, ctx, requests } = await prepare(() => ({
    status: 200,
    body: TICKS_BODY,
  }));

  const result = await run(ctx);
  expect(result).toMatchObject({ processed: 1, failed: 0, blocked: false });
  expect(requests).toEqual([TICK_PATH]);

  const gz = path.join(rawRoot, "ticks", INS_CODE, `${DAY}.json.gz`);
  expect(gunzipSync(readFileSync(gz)).toString("utf8")).toBe(TICKS_BODY);

  const job = await db.prisma.crawlJob.findUnique({ where: { key: KEY } });
  expect(job?.status).toBe("DONE");

  const raw = await db.prisma.rawFile.findUnique({
    where: {
      kind_insCode_date: {
        kind: "TICKS",
        insCode: INS_CODE,
        date: yyyymmddToUtcDate(DAY),
      },
    },
  });
  expect(raw?.httpStatus).toBe(200);
  expect(raw?.bytes).toBe(Buffer.byteLength(TICKS_BODY));

  const lines = readFileSync(path.join(rawRoot, "logs", "crawl.jsonl"), "utf8")
    .trim()
    .split("\n");
  expect(lines).toHaveLength(1);
  expect(JSON.parse(lines[0])).toMatchObject({
    outcome: "DONE",
    kind: "TICKS",
    httpStatus: 200,
    bytes: Buffer.byteLength(TICKS_BODY),
  });
});

it("resumes without re-requesting a day whose usable raw file already exists", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, requests } = await prepare(() => ({
    status: 200,
    body: TICKS_BODY,
  }));

  await run(ctx);
  // simulate the interrupted run that `crawl --limit` is meant to survive
  await db.prisma.crawlJob.update({
    where: { key: KEY },
    data: {
      status: "PENDING",
      attempts: 0,
      nextRunAt: new Date(Date.now() - 1000),
    },
  });

  const second = await run(ctx);
  expect(second.processed).toBe(1);
  expect(requests).toHaveLength(1);
});

it("keeps the raw body of an empty HTTP 500, retries it, and does not trip the breaker", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { rawRoot, ctx } = await prepare((requestPath, seen) =>
    requestPath === TICK_PATH && seen === 1
      ? { status: 500, body: "" }
      : { status: 200, body: TICKS_BODY },
  );

  const first = await run(ctx, 1);
  expect(first).toMatchObject({ processed: 0, failed: 1, blocked: false });

  const job = await db.prisma.crawlJob.findUnique({ where: { key: KEY } });
  expect(job?.status).toBe("PENDING");
  expect(job?.attempts).toBe(1);
  expect(job && job.nextRunAt.getTime()).toBeGreaterThan(Date.now());

  // the flake response is kept, but a 500 body is not a usable file
  const gz = path.join(rawRoot, "ticks", INS_CODE, `${DAY}.json.gz`);
  expect(readFileSync(gz)).toBeInstanceOf(Uint8Array);
  const raw = await db.prisma.rawFile.findFirst({ where: { kind: "TICKS" } });
  expect(raw?.httpStatus).toBe(500);

  await db.prisma.crawlJob.update({
    where: { key: KEY },
    data: { nextRunAt: new Date(Date.now() - 1000) },
  });
  const second = await run(ctx, 1);
  expect(second.processed).toBe(1);
});

it("re-fetches an empty stored day when the daily bar says it traded", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const empty = JSON.stringify({ tradeHistory: [] });
  const { rawRoot, ctx, requests } = await prepare((_path, seen) => ({
    status: 200,
    body: seen === 1 ? empty : TICKS_BODY,
  }));
  const instrument = await db.prisma.instrument.findFirstOrThrow();
  await db.prisma.dailyBar.create({
    data: {
      instrumentId: instrument.id,
      date: yyyymmddToUtcDate(DAY),
      tradeCount: 3,
    },
  });

  await run(ctx, 1);
  const gz = path.join(rawRoot, "ticks", INS_CODE, `${DAY}.json.gz`);
  expect(gunzipSync(readFileSync(gz)).toString("utf8")).toBe(empty);

  await db.prisma.crawlJob.update({
    where: { key: KEY },
    data: {
      status: "PENDING",
      attempts: 0,
      nextRunAt: new Date(Date.now() - 1000),
    },
  });
  const second = await run(ctx, 1);
  expect(second.processed).toBe(1);
  expect(requests).toHaveLength(2);
  expect(
    JSON.parse(gunzipSync(readFileSync(gz)).toString("utf8")).tradeHistory,
  ).toHaveLength(3);
});

it("re-queues a tick day the site answered empty while its daily bar says it traded", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await prepare(() => ({ status: 200, body: TICKS_BODY }));
  const instrument = await db.prisma.instrument.findFirstOrThrow();
  await db.prisma.qualityReport.create({
    data: {
      instrumentId: instrument.id,
      date: yyyymmddToUtcDate(DAY),
      status: "MISMATCH",
      ticksParsed: 0,
      dailyTradeCount: 3,
      matchRatio: 0,
    },
  });
  await db.prisma.crawlJob.update({
    where: { key: KEY },
    data: { status: "DONE", attempts: 1 },
  });

  expect(await requeueEmptyTickJobs(db.prisma)).toBe(1);
  const requeued = await db.prisma.crawlJob.findUnique({ where: { key: KEY } });
  expect(requeued?.status).toBe("PENDING");

  await db.prisma.crawlJob.update({
    where: { key: KEY },
    data: { status: "DONE", attempts: 3 },
  });
  expect(await requeueEmptyTickJobs(db.prisma)).toBe(0);
});

it("trips the circuit breaker on repeated 403s and leaves the queue resumable", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx } = await prepare(() => ({
    status: 403,
    body: "<html>forbidden</html>",
  }));
  // the breaker needs N consecutive refusals (default 5) before it stops the crawl
  await db.prisma.crawlJob.createMany({
    data: [1, 2, 3, 4, 5, 6].map((n) => ({
      key: ticksJobKey(`99999${n}`, DAY),
      kind: "TICKS" as const,
      insCode: `99999${n}`,
      date: yyyymmddToUtcDate(DAY),
    })),
  });
  ctx.maxAttempts = 99;

  const result = await run(ctx, 20);
  expect(result.blocked).toBe(true);
  expect(ctx.circuit.consecutiveBlocked).toBeGreaterThanOrEqual(5);
  expect(
    await db.prisma.crawlJob.count({ where: { status: "PENDING" } }),
  ).toBeGreaterThan(0);
});

it("measures bytes per response and rate so the disk estimate uses real numbers", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx } = await prepare(() => ({ status: 200, body: TICKS_BODY }));
  await run(ctx, 1);

  const { snapshot } = await import("@/lib/crawlLog");
  const measured = snapshot(ctx.metrics, 0);
  expect(measured.avgBytesPerResponse).toBe(Buffer.byteLength(TICKS_BODY));
  expect(measured.requestsPerMinute).toBeGreaterThan(0);
});
