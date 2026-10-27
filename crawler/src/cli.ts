import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { JobKind } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { eachYyyymmdd, yyyymmddToUtcDate } from "@/lib/dates";
import { parseFlags } from "./flags";
import {
  assertDisk,
  createCircuit,
  isTehranMarketHours,
  noteOutcome,
  freeDiskGb,
} from "@/lib/guards";
import { createFetcher } from "./http";
import {
  claimJob,
  claimNextJob,
  completeJob,
  discoverJobKey,
  enqueueDailyJobs,
  enqueueDiscoverDays,
  failJob,
  jobCounts,
  pendingJobCount,
  recentFailures,
  resetStaleRunning,
} from "@/lib/queue";
import { processDiscoverDay } from "./discover";
import { ingestWatch, processInfo } from "./info";
import { registryCounts } from "./registry";
import { fixtureRegistryReport } from "./fixtureReport";
import { processDaily } from "./daily";
import { planTickJobs } from "./plan";
import {
  ALL_JOB_KINDS,
  clearBlocked,
  ensureControl,
  isWorkerAlive,
  readControl,
} from "@/lib/control";
import { buildJobRunner, type ClaimedJob } from "./runJob";
import {
  createLoopContext,
  runPendingJobs,
  type JobLoopContext,
} from "./worker";
import { runWorker } from "./work";
import { formatSchedule, parseSchedule } from "@/lib/schedule";
import { snapshot } from "@/lib/crawlLog";
import { cleanTicks } from "./clean";
import { openPool } from "./copy";
import {
  collectQuality,
  qualityGapCsv,
  qualityMarkdown,
} from "@/lib/queries/quality";
import { buildCandles, dayBounds } from "./candles";
import { isTimeframe, TIMEFRAMES } from "@/lib/candles";

const HELP = `tsetmc-options crawler

  npm run crawler -- report
  npm run crawler -- discover --from 2026-10-17 --to 2026-10-17 --offline
  npm run crawler -- info --offline --watch
  npm run crawler -- daily --offline --insCode 637801642303120
  npm run crawler -- plan --dry-run
  npm run crawler -- crawl --kind TICKS --limit 200 --ignore-market-hours
  npm run crawler -- work --autostart
  npm run crawler -- clean --limit 50
  npm run crawler -- quality
  npm run crawler -- candles --tf M5
  npm run crawler -- status

Flags: --from --to --limit --insCode --kind --offline --dry-run --ignore-market-hours
       --all-days --watch --autostart --resume-after-block
`;

function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

async function cmdDiscover(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  mkdirSync(config.RAW_DATA_DIR, { recursive: true });
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);
  if (!flags.ignoreMarketHours && isTehranMarketHours()) {
    throw new Error(
      "Tehran market hours 09:00–12:30; pass --ignore-market-hours only for tiny tests",
    );
  }
  if (!flags.from) {
    throw new Error(
      "discover requires --from YYYY-MM-DD (add --to and --limit to cap work)",
    );
  }
  const from = flags.from;
  const to = flags.to ?? flags.from;
  const days = eachYyyymmdd(from, to, !flags.allDays);
  const limited = flags.limit ? days.slice(0, flags.limit) : days;
  if (flags.dryRun) {
    printJson({ from, to, days: limited.length, sample: limited.slice(0, 10) });
    return;
  }
  await resetStaleRunning(prisma);
  const enqueued = await enqueueDiscoverDays(prisma, limited);
  const fetch = flags.offline
    ? undefined
    : createFetcher({
        timeoutMs: config.REQUEST_TIMEOUT_MS,
        delayMs: config.REQUEST_DELAY_MS,
      });
  const circuit = createCircuit();
  let processed = 0;
  let seen = 0;
  let candidates = 0;
  let classified = 0;
  for (const yyyymmdd of limited) {
    const job = await prisma.crawlJob.upsert({
      where: { key: discoverJobKey(yyyymmdd) },
      create: {
        key: discoverJobKey(yyyymmdd),
        kind: "DISCOVER_DAY",
        date: yyyymmddToUtcDate(yyyymmdd),
        status: "RUNNING",
        attempts: 1,
      },
      update: { status: "RUNNING", attempts: { increment: 1 } },
    });
    try {
      const result = await processDiscoverDay({
        prisma,
        rawRoot: config.RAW_DATA_DIR,
        yyyymmdd,
        offline: flags.offline,
        dryRun: false,
        fetch,
        baseUrl: config.TSETMC_BASE_URL,
      });
      await completeJob(prisma, job.id, result.httpStatus);
      seen += result.seen;
      candidates += result.candidates;
      classified += result.classified;
      processed += 1;
      noteOutcome(circuit, "ok");
    } catch (error) {
      const kind =
        error && typeof error === "object" && "kind" in error
          ? (error as { kind: "ok" | "retryable" | "blocked" }).kind
          : "retryable";
      const httpStatus =
        error && typeof error === "object" && "httpStatus" in error
          ? Number((error as { httpStatus: number }).httpStatus)
          : 0;
      const next = noteOutcome(circuit, kind, String(error));
      Object.assign(circuit, next);
      await failJob(
        prisma,
        job.id,
        job.attempts,
        config.MAX_ATTEMPTS,
        httpStatus,
        error instanceof Error ? error.message : String(error),
      );
      if (circuit.blocked) {
        throw new Error(
          `BLOCKED: ${circuit.reason}. Stop. Tell the course mentor. Do not retry aggressively.`,
        );
      }
    }
  }
  let watch = null;
  if (flags.watch || flags.offline) {
    watch = await ingestWatch({
      prisma,
      rawRoot: config.RAW_DATA_DIR,
      offline: flags.offline,
      fetch,
      baseUrl: config.TSETMC_BASE_URL,
    });
  }
  printJson({
    command: "discover",
    enqueued,
    processed,
    seen,
    candidates,
    classified,
    from,
    to,
    watch,
    registry: await registryCounts(prisma),
  });
}

async function cmdInfo(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  mkdirSync(config.RAW_DATA_DIR, { recursive: true });
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);
  if (!flags.ignoreMarketHours && isTehranMarketHours()) {
    throw new Error(
      "Tehran market hours 09:00–12:30; pass --ignore-market-hours only for tiny tests",
    );
  }
  const fetch = flags.offline
    ? undefined
    : createFetcher({
        timeoutMs: config.REQUEST_TIMEOUT_MS,
        delayMs: config.REQUEST_DELAY_MS,
      });
  await resetStaleRunning(prisma);
  const limit = flags.limit ?? Number.POSITIVE_INFINITY;
  let processed = 0;
  let skipped = 0;
  const circuit = createCircuit();
  while (processed < limit) {
    const job = await claimJob(prisma, "INSTRUMENT_INFO");
    if (!job?.insCode) break;
    try {
      const result = await processInfo({
        prisma,
        rawRoot: config.RAW_DATA_DIR,
        insCode: job.insCode,
        offline: flags.offline,
        dryRun: false,
        fetch,
        baseUrl: config.TSETMC_BASE_URL,
      });
      if (result.kind === "SKIPPED_NO_RAW") {
        await completeJob(prisma, job.id, 0, "SKIPPED");
        skipped += 1;
      } else {
        await completeJob(prisma, job.id, result.httpStatus);
        processed += 1;
      }
      noteOutcome(circuit, "ok");
    } catch (error) {
      const kind =
        error && typeof error === "object" && "kind" in error
          ? (error as { kind: "ok" | "retryable" | "blocked" }).kind
          : "retryable";
      const next = noteOutcome(circuit, kind, String(error));
      Object.assign(circuit, next);
      await failJob(
        prisma,
        job.id,
        job.attempts,
        config.MAX_ATTEMPTS,
        0,
        error instanceof Error ? error.message : String(error),
      );
      if (circuit.blocked) {
        throw new Error(
          `BLOCKED: ${circuit.reason}. Stop. Tell the course mentor. Do not retry aggressively.`,
        );
      }
    }
  }
  let watch = null;
  if (flags.watch || flags.offline) {
    watch = await ingestWatch({
      prisma,
      rawRoot: config.RAW_DATA_DIR,
      offline: flags.offline,
      fetch,
      baseUrl: config.TSETMC_BASE_URL,
    });
  }
  printJson({
    command: "info",
    processed,
    skipped,
    watch,
    registry: await registryCounts(prisma),
  });
}

async function cmdDaily(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  mkdirSync(config.RAW_DATA_DIR, { recursive: true });
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);
  if (!flags.ignoreMarketHours && isTehranMarketHours()) {
    throw new Error(
      "Tehran market hours 09:00–12:30; pass --ignore-market-hours only for tiny tests",
    );
  }
  const fetch = flags.offline
    ? undefined
    : createFetcher({
        timeoutMs: config.REQUEST_TIMEOUT_MS,
        delayMs: config.REQUEST_DELAY_MS,
      });
  await resetStaleRunning(prisma);
  const codes = flags.insCode
    ? [flags.insCode]
    : (
        await prisma.instrument.findMany({
          where: { optionType: { not: null } },
          select: { insCode: true },
        })
      ).map((row) => row.insCode);
  const enqueued = flags.dryRun ? 0 : await enqueueDailyJobs(prisma, codes);
  const limit = flags.limit ?? Number.POSITIVE_INFINITY;
  let processed = 0;
  let skipped = 0;
  let bars = 0;
  let withTrades = 0;
  const circuit = createCircuit();
  if (flags.dryRun) {
    printJson({
      command: "daily",
      dryRun: true,
      instruments: codes.length,
      sample: codes.slice(0, 8),
    });
    return;
  }
  while (processed + skipped < limit) {
    const job = await claimJob(prisma, "DAILY_HISTORY", flags.insCode);
    if (!job?.insCode) break;
    try {
      const result = await processDaily({
        prisma,
        rawRoot: config.RAW_DATA_DIR,
        insCode: job.insCode,
        offline: flags.offline,
        dryRun: false,
        fetch,
        baseUrl: config.TSETMC_BASE_URL,
      });
      if (result.kind === "SKIPPED_NO_RAW") {
        await completeJob(prisma, job.id, 0, "SKIPPED");
        skipped += 1;
      } else {
        await completeJob(prisma, job.id, result.httpStatus);
        processed += 1;
        bars += result.bars;
        withTrades += result.withTrades;
      }
      noteOutcome(circuit, "ok");
    } catch (error) {
      const kind =
        error && typeof error === "object" && "kind" in error
          ? (error as { kind: "ok" | "retryable" | "blocked" }).kind
          : "retryable";
      const next = noteOutcome(circuit, kind, String(error));
      Object.assign(circuit, next);
      await failJob(
        prisma,
        job.id,
        job.attempts,
        config.MAX_ATTEMPTS,
        0,
        error instanceof Error ? error.message : String(error),
      );
      if (circuit.blocked) {
        throw new Error(
          `BLOCKED: ${circuit.reason}. Stop. Tell the course mentor. Do not retry aggressively.`,
        );
      }
    }
  }
  printJson({
    command: "daily",
    enqueued,
    processed,
    skipped,
    bars,
    withTrades,
    registry: await registryCounts(prisma),
  });
}

async function cmdPlan(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const result = await planTickJobs(prisma, {
    from: flags.from,
    to: flags.to,
    insCode: flags.insCode,
    limit: flags.limit,
    dryRun: flags.dryRun,
  });
  printJson({ command: "plan", ...result });
}

function selectedKinds(kindFlag?: string): JobKind[] {
  if (!kindFlag) return ALL_JOB_KINDS;
  const upper = kindFlag.toUpperCase() as JobKind;
  if (!ALL_JOB_KINDS.includes(upper)) {
    throw new Error(`--kind must be one of ${ALL_JOB_KINDS.join(", ")}`);
  }
  return [upper];
}

function makeLoopContext(flags: {
  offline: boolean;
  dryRun: boolean;
  kind?: string;
}): {
  ctx: JobLoopContext;
  kinds: JobKind[];
} {
  const config = env();
  mkdirSync(config.RAW_DATA_DIR, { recursive: true });
  mkdirSync(config.CRAWL_LOG_DIR, { recursive: true });
  const kinds = selectedKinds(flags.kind);
  const fetcher = createFetcher({
    timeoutMs: config.REQUEST_TIMEOUT_MS,
    delayMs: config.REQUEST_DELAY_MS,
  });
  const ctx = createLoopContext({
    prisma,
    rawRoot: config.RAW_DATA_DIR,
    logDir: config.CRAWL_LOG_DIR,
    kinds,
    maxAttempts: config.MAX_ATTEMPTS,
    minFreeDiskGb: config.MIN_FREE_DISK_GB,
    runner: buildJobRunner({
      prisma,
      rawRoot: config.RAW_DATA_DIR,
      baseUrl: config.TSETMC_BASE_URL,
      fetch: fetcher,
      offline: flags.offline,
      dryRun: flags.dryRun,
    }),
  });
  return { ctx, kinds };
}

async function cmdCrawl(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);
  await resetStaleRunning(prisma);
  await ensureControl(prisma, ALL_JOB_KINDS);
  if (flags.resumeAfterBlock) await clearBlocked(prisma);

  const { ctx, kinds } = makeLoopContext(flags);
  if (flags.dryRun) {
    printJson({
      command: "crawl",
      dryRun: true,
      kinds,
      pending: await pendingJobCount(prisma, kinds),
    });
    return;
  }

  const result = await runPendingJobs(ctx, {
    claim: () => claimNextJob(prisma, kinds) as Promise<ClaimedJob | null>,
    limit: flags.limit ?? Number.POSITIVE_INFINITY,
    ignoreMarketHours: flags.ignoreMarketHours,
    schedule: parseSchedule(config.CRAWL_SCHEDULE),
  });

  if (result.blocked) {
    throw new Error(
      `BLOCKED: ${ctx.circuit.reason ?? "TSETMC refused the crawler"}. ` +
        "Stop, tell the course mentor, then rerun with --resume-after-block once resolved.",
    );
  }

  printJson({
    command: "crawl",
    kinds,
    ...result,
    measurements: snapshot(ctx.metrics, await pendingJobCount(prisma, kinds)),
    registry: await registryCounts(prisma),
  });
}

async function cmdWork(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);
  await resetStaleRunning(prisma);

  const { ctx } = makeLoopContext(flags);
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    process.stdout.write("\nstopping after the current request\n");
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const result = await runWorker(ctx, {
    autostart: flags.autostart,
    intervalMs: config.WORKER_INTERVAL_MS,
    scheduleRaw: config.CRAWL_SCHEDULE,
  });

  if (result.stopped === "BLOCKED") {
    process.exitCode = 1;
  }
  printJson({
    command: "work",
    ...result,
    measurements: snapshot(ctx.metrics, 0),
  });
}

/**
 * raw gzip -> Tick + QualityReport. Offline by design: it never touches the network (docs/06),
 * so it can be rerun any time the cleaning rules change.
 */
async function cmdClean(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  const pool = openPool(config.DATABASE_URL);
  try {
    const summary = await cleanTicks({
      prisma,
      pool,
      rawRoot: config.RAW_DATA_DIR,
      from: flags.from,
      to: flags.to,
      insCode: flags.insCode,
      limit: flags.limit,
      dryRun: flags.dryRun,
    });
    printJson({ command: "clean", dryRun: flags.dryRun, ...summary });
  } finally {
    await pool.end();
  }
}

async function cmdQuality(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  const metrics = await collectQuality(prisma, {
    gapLimit: flags.limit ?? 2000,
  });
  mkdirSync(config.EXPORT_DIR, { recursive: true });
  const files = {
    markdown: path.join(config.EXPORT_DIR, "quality-summary.md"),
    gapsCsv: path.join(config.EXPORT_DIR, "quality-gaps.csv"),
  };
  const markdown = qualityMarkdown(metrics);
  writeFileSync(files.markdown, markdown);
  writeFileSync(files.gapsCsv, qualityGapCsv(metrics));
  process.stdout.write(markdown);
  printJson({
    command: "quality",
    statusDays: metrics.statusDays,
    checks: metrics.checks,
    exports: files,
  });
}

async function cmdCandles(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const tf = (flags.tf ?? "M5").toUpperCase();
  if (!isTimeframe(tf)) {
    throw new Error(`--tf must be one of ${TIMEFRAMES.join(", ")}`);
  }
  const bounds = dayBounds(flags.from, flags.to);
  const summaries = [];
  for (const timeframe of flags.tf ? [tf] : TIMEFRAMES) {
    summaries.push(
      await buildCandles(prisma, {
        timeframe,
        dryRun: flags.dryRun,
        insCode: flags.insCode,
        ...bounds,
      }),
    );
  }
  printJson({ command: "candles", dryRun: flags.dryRun, summaries });
}

async function cmdStatus(): Promise<void> {
  const config = env();
  const control = await readControl(prisma);
  const pending = await pendingJobCount(prisma, ALL_JOB_KINDS);
  printJson({
    jobs: await jobCounts(prisma),
    pending,
    registry: await registryCounts(prisma),
    ticks: await prisma.tick.count(),
    qualityDays: await prisma.qualityReport.count(),
    control,
    workerAlive: isWorkerAlive(control?.heartbeatAt ?? null),
    diskFreeGb: Math.round(freeDiskGb(config.RAW_DATA_DIR) * 10) / 10,
    schedule: formatSchedule(parseSchedule(config.CRAWL_SCHEDULE)),
    marketHoursNow: isTehranMarketHours(),
    recentFailures: await recentFailures(prisma),
  });
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.help || flags.command === "help") {
    process.stdout.write(HELP);
    return;
  }
  try {
    if (flags.command === "discover") await cmdDiscover();
    else if (flags.command === "info") await cmdInfo();
    else if (flags.command === "daily") await cmdDaily();
    else if (flags.command === "plan") await cmdPlan();
    else if (flags.command === "crawl") await cmdCrawl();
    else if (flags.command === "work") await cmdWork();
    else if (flags.command === "clean") await cmdClean();
    else if (flags.command === "quality") await cmdQuality();
    else if (flags.command === "candles") await cmdCandles();
    else if (flags.command === "status") await cmdStatus();
    else if (flags.command === "report") printJson(fixtureRegistryReport());
    else {
      process.stderr.write(HELP);
      process.exitCode = 1;
    }
  } finally {
    if (flags.command !== "report" && flags.command !== "help" && !flags.help) {
      await prisma.$disconnect();
    }
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
