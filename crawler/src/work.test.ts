import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, type TestContext } from "vitest";
import { ticksJobKey } from "@/lib/plan";
import { createFetcher } from "./http";
import { buildJobRunner } from "./runJob";
import { enqueueTickJobs, resetStaleRunning } from "@/lib/queue";
import { createLoopContext, type JobLoopContext } from "./worker";
import {
  ensureControl,
  isWorkerAlive,
  readControl,
  setDesiredState,
} from "@/lib/control";
import { allowedKinds, runDrainFinish, runWorker } from "./work";
import { startMockServer, type MockServer } from "./mockServer";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";

const INS_CODE = "637801642303120";
const DAY = "20261017";
const KEY = ticksJobKey(INS_CODE, DAY);
const TICKS_BODY =
  '{"tradeHistory":[{"nTran":1,"hEven":93823,"pTran":1000,"qTitTran":5,"canceled":0}]}';

let db: TestDatabase | null = null;
const dirs: string[] = [];
const mocks: MockServer[] = [];

beforeAll(async () => {
  if (await databaseAvailable()) db = await createTestDatabase();
});

afterAll(async () => {
  for (const mock of mocks) await mock.close();
  await db?.close();
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

type Fixture = {
  ctx: JobLoopContext;
  mock: MockServer;
  prisma: TestDatabase["prisma"];
};

async function workerFixture(
  respond: () => { status: number; body: string } = () => ({
    status: 200,
    body: TICKS_BODY,
  }),
): Promise<Fixture> {
  if (!db) throw new Error("no test database");
  const mock = await startMockServer(respond);
  mocks.push(mock);
  const rawRoot = mkdtempSync(path.join(tmpdir(), "tsetmc-work-"));
  dirs.push(rawRoot);
  const prisma = db.prisma;
  await db.reset();
  await prisma.instrument.create({
    data: { insCode: INS_CODE, symbol: "ضهرم7054", optionType: "CALL" },
  });
  await enqueueTickJobs(prisma, [{ insCode: INS_CODE, yyyymmdd: DAY }]);
  const ctx = createLoopContext({
    prisma,
    rawRoot,
    logDir: path.join(rawRoot, "logs"),
    kinds: ["TICKS"],
    maxAttempts: 6,
    minFreeDiskGb: 0,
    quiet: true,
    runner: buildJobRunner({
      prisma,
      rawRoot,
      baseUrl: mock.baseUrl,
      fetch: createFetcher({ timeoutMs: 5000, delayMs: 0 }),
      offline: false,
      dryRun: false,
    }),
  });
  return { ctx, mock, prisma };
}

/** a one-minute local window that definitely does not contain "now" */
function outsideWindow(now = new Date()): string {
  const hour = (now.getHours() + 13) % 24;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(hour)}:00-${pad(hour)}:01`;
}

it("stays idle while the control row says PAUSED and claims nothing", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, mock, prisma } = await workerFixture();
  await ensureControl(prisma, ["TICKS"]);

  const result = await runWorker(ctx, {
    autostart: false,
    intervalMs: 5,
    scheduleRaw: "",
    maxLoops: 3,
  });

  expect(result.stopped).toBeNull();
  expect(mock.requests).toHaveLength(0);
  const control = await readControl(prisma);
  expect(control?.desiredState).toBe("PAUSED");
  expect(control?.workerState).toBe("PAUSED");
  expect(isWorkerAlive(control?.heartbeatAt ?? null)).toBe(true);
  expect(
    await prisma.crawlJob.count({ where: { key: KEY, status: "PENDING" } }),
  ).toBe(1);
});

it("runs when the UI flipped the control row to RUNNING and hearts every loop", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, mock, prisma } = await workerFixture();
  await ensureControl(prisma, ["TICKS"]);
  await setDesiredState(prisma, "RUNNING");

  const result = await runWorker(ctx, {
    autostart: false,
    intervalMs: 5,
    scheduleRaw: "",
    maxLoops: 4,
  });

  expect(result.blocked).toBe(false);
  expect(mock.requests).toHaveLength(1);
  const control = await readControl(prisma);
  expect(control?.workerState).toBe("IDLE_QUEUE");
  expect(isWorkerAlive(control?.heartbeatAt ?? null)).toBe(true);
  const job = await prisma.crawlJob.findUnique({ where: { key: KEY } });
  expect(job?.status).toBe("DONE");
});

it("finishes the job in flight and claims nothing more after a stop signal", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  let stopping = false;
  const { ctx, mock, prisma } = await workerFixture(() => {
    // A Ctrl-C lands while the request is in flight.
    stopping = true;
    return { status: 200, body: TICKS_BODY };
  });
  await ensureControl(prisma, ["TICKS"]);
  await setDesiredState(prisma, "RUNNING");

  const result = await runWorker(ctx, {
    autostart: false,
    intervalMs: 1,
    scheduleRaw: "",
    shouldStop: () => stopping,
  });

  expect(result.stopped).toBe("SIGNAL");
  expect(mock.requests).toHaveLength(1);
  const job = await prisma.crawlJob.findUnique({ where: { key: KEY } });
  expect(job?.status).toBe("DONE");
});

it("finishes a drained queue once, and a failing finish does not stop the worker", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, prisma } = await workerFixture();
  await ensureControl(prisma, ["TICKS"]);
  await setDesiredState(prisma, "RUNNING");

  let drains = 0;
  const result = await runWorker(ctx, {
    autostart: false,
    intervalMs: 5,
    scheduleRaw: "",
    maxLoops: 4,
    onQueueDrained: async () => {
      drains += 1;
      throw new Error("clean failed");
    },
  });

  // once for the job that emptied the queue, not once per idle loop after it
  expect(drains).toBe(1);
  expect(result.stopped).toBeNull();
  expect(result.blocked).toBe(false);
});

it("repairs stranded days once at startup, even with an empty queue", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, mock, prisma } = await workerFixture();
  await ensureControl(prisma, ["TICKS"]);
  await setDesiredState(prisma, "RUNNING");
  await prisma.crawlJob.deleteMany({ where: { key: KEY } });

  let starts = 0;
  const result = await runWorker(ctx, {
    autostart: false,
    intervalMs: 5,
    scheduleRaw: "",
    maxLoops: 3,
    onStart: async () => {
      starts += 1;
      throw new Error("repair failed");
    },
  });

  // A stop between the last fetch and the drain leaves days uncleaned; the repair must run when
  // the worker comes back even though there is nothing left to claim, and it must not kill it.
  expect(starts).toBe(1);
  expect(result.stopped).toBeNull();
  expect(result.blocked).toBe(false);
  expect(mock.requests).toHaveLength(0);
});

it("idles outside the schedule window instead of exiting", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, mock, prisma } = await workerFixture();
  await ensureControl(prisma, ["TICKS"]);
  await setDesiredState(prisma, "RUNNING");

  const result = await runWorker(ctx, {
    autostart: false,
    intervalMs: 5,
    scheduleRaw: outsideWindow(),
    maxLoops: 2,
  });

  expect(mock.requests).toHaveLength(0);
  expect(result.stopped).toBeNull();
  expect(await readControl(prisma).then((c) => c?.workerState)).toBe(
    "IDLE_SCHEDULE",
  );
});

it("persists a tripped breaker into the control row so the UI can show and clear it", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, prisma } = await workerFixture(() => ({
    status: 429,
    body: "too many requests",
  }));
  await ensureControl(prisma, ["TICKS"]);
  await setDesiredState(prisma, "RUNNING");
  await prisma.crawlJob.delete({ where: { key: KEY } });
  await enqueueTickJobs(
    prisma,
    [1, 2, 3, 4, 5, 6].map((n) => ({ insCode: `99999${n}`, yyyymmdd: DAY })),
  );
  ctx.maxAttempts = 99;

  const result = await runWorker(ctx, {
    autostart: false,
    intervalMs: 5,
    scheduleRaw: "",
    maxLoops: 40,
  });

  expect(result).toMatchObject({ blocked: true, stopped: "BLOCKED" });
  const control = await readControl(prisma);
  expect(control?.blocked).toBe(true);
  expect(control?.workerState).toBe("BLOCKED");
  expect(control?.blockedReason).toMatch(/429/);
});

it("ignores job kinds the control row does not allow", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { ctx, mock, prisma } = await workerFixture();
  await ensureControl(prisma, ["TICKS"]);
  await setDesiredState(prisma, "RUNNING");
  await prisma.crawlControl.update({
    where: { id: 1 },
    data: { kinds: ["DISCOVER_DAY"] },
  });

  await runWorker(ctx, {
    autostart: false,
    intervalMs: 5,
    scheduleRaw: "",
    maxLoops: 3,
  });

  expect(mock.requests).toHaveLength(0);
  expect(
    await prisma.crawlJob.count({ where: { key: KEY, status: "PENDING" } }),
  ).toBe(1);
});

it("marks a job left RUNNING by a crash claimable again", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  const { prisma } = await workerFixture();
  await prisma.crawlJob.update({
    where: { key: KEY },
    data: { status: "RUNNING" },
  });
  expect(await resetStaleRunning(prisma)).toBe(1);
  expect(
    await prisma.crawlJob.count({ where: { key: KEY, status: "PENDING" } }),
  ).toBe(1);
});

it("limits the worker to the kinds the control row allows", () => {
  expect(allowedKinds(["TICKS", "DAILY_HISTORY"], ["TICKS"])).toEqual([
    "TICKS",
  ]);
});

it("runs queue maintenance even when post-processing fails", async () => {
  let maintained = false;
  const result = await runDrainFinish(
    async () => {
      throw new Error("candle rebuild cancelled");
    },
    async () => {
      maintained = true;
      return 42;
    },
  );
  // A cancelled/failed rebuild must not skip the re-plan: the histories fetched this pass still
  // need to become tick jobs, or coverage stalls "partial".
  expect(result.postProcess).toBeNull();
  expect(result.maintenance).toBe(42);
  expect(maintained).toBe(true);
});

it("keeps the post-processing result when it succeeds", async () => {
  const result = await runDrainFinish(
    async () => "cleaned",
    async () => 7,
  );
  expect(result.postProcess).toBe("cleaned");
  expect(result.maintenance).toBe(7);
});
