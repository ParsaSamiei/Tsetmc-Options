import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { JobKind, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { eachYyyymmdd, formatYyyymmdd, yyyymmddToUtcDate } from "@/lib/dates";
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
  enqueueRange,
  failJob,
  jobCounts,
  pendingJobCount,
  planTickJobs,
  recentFailures,
  recentTradingDays,
  requeueEmptyTickJobs,
  resetStaleRunning,
} from "@/lib/queue";
import { processDiscoverDay } from "./discover";
import { ingestWatch, processInfo } from "./info";
import { linkInstruments, registryCounts } from "./registry";
import { fixtureRegistryReport } from "./fixtureReport";
import { processDaily } from "./daily";
import {
  findUncleanedTickDays,
  postProcessDays,
  type PostProcessResult,
} from "./pipeline";
import { PostProgressTracker, type PipelineReport } from "./progress";
import {
  ALL_JOB_KINDS,
  clearBlocked,
  ensureControl,
  isWorkerAlive,
  readControl,
  writePostProgress,
} from "@/lib/control";
import { buildJobRunner, type ClaimedJob } from "./runJob";
import {
  createLoopContext,
  runPendingJobs,
  type JobLoopContext,
} from "./worker";
import { runDrainFinish, runWorker } from "./work";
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
import { ingestRaw } from "./ingest";

const HELP = `tsetmc-options crawler

  npm run crawler -- report
  npm run crawler -- discover --from 2026-10-17 --to 2026-10-17 --offline
  npm run crawler -- info --offline --watch
  npm run crawler -- daily --offline --insCode 637801642303120
  npm run crawler -- plan --dry-run
  npm run crawler -- crawl --last 10              one command: queue, drain, clean, candles
  npm run crawler -- crawl --kind TICKS --limit 200 --ignore-market-hours
  npm run crawler -- work --autostart
  npm run crawler -- clean --limit 50
  npm run crawler -- ingest --reset             rebuild the whole DB from raw files, offline
  npm run crawler -- quality                       all history
  npm run crawler -- quality --from 2024-03-20     from the start of 1403 (1402 and earlier excluded)
  npm run crawler -- candles --tf M5
  npm run crawler -- status

Flags: --from --to --last --limit --insCode --kind --offline --dry-run --ignore-market-hours
       --all-days --watch --autostart --resume-after-block --no-post --reset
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
  const range = await planRange(prisma, flags);
  const result = await planTickJobs(prisma, {
    from: range?.from,
    to: range?.to,
    insCode: flags.insCode,
    limit: flags.limit,
    dryRun: flags.dryRun,
  });
  printJson({ command: "plan", range, ...result });
}

/** `--last 10` wins over `--from/--to`, because the trading days are already in the database. */
async function planRange(
  client: PrismaClient,
  flags: { from?: string; to?: string; last?: number },
): Promise<{ from?: string; to?: string }> {
  if (!flags.last) return { from: flags.from, to: flags.to };
  const range = await recentTradingDays(client, flags.last);
  if (!range) throw new Error("the database has no traded days to plan from");
  return range;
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
      firstTimeoutMs: config.REQUEST_TIMEOUT_FIRST_MS,
      retryTimeoutMs: config.REQUEST_TIMEOUT_RETRY_MS,
      offline: flags.offline,
      dryRun: flags.dryRun,
    }),
  });
  return { ctx, kinds };
}

async function cmdCrawl(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  const startedAt = new Date();
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);
  await resetStaleRunning(prisma);
  await ensureControl(prisma, ALL_JOB_KINDS);
  if (flags.resumeAfterBlock) await clearBlocked(prisma);

  const { ctx, kinds } = makeLoopContext(flags);
  // `crawl --last 10` is the whole ask in one command: queue the range the same way the page's
  // preset does (discover, daily history, ticks), then drain it below. Without a range it only
  // drains what is already queued, which is what a long-lived worker does.
  const range = await planRange(prisma, flags);
  const queued = range.from
    ? await enqueueRange(prisma, {
        kinds: ["DISCOVER_DAY", "DAILY_HISTORY", "TICKS"],
        from: range.from,
        to: range.to ?? range.from,
        dryRun: flags.dryRun,
      })
    : null;
  if (flags.dryRun) {
    printJson({
      command: "crawl",
      dryRun: true,
      kinds,
      queued,
      pending: await pendingJobCount(prisma, kinds),
    });
    return;
  }

  const schedule = parseSchedule(config.CRAWL_SCHEDULE);
  let remaining = flags.limit ?? Number.POSITIVE_INFINITY;
  let since = startedAt;
  const result = { processed: 0, failed: 0, blocked: false };
  const postProcess: FinishedDays[] = [];
  let replanned: { from: string; to: string } | null = null;

  // Draining the queue uncovers work the queue could not have named when it was filled: the daily
  // history that proves a contract traded may still have been queued, a discover day may have listed
  // new contracts, and today's session only becomes visible once the history lands. Finishing the
  // fetched days, re-planning and draining again makes `crawl --last 10` complete a range in one
  // command instead of leaving the contracts that refreshed late without ticks.
  for (let pass = 0; pass < 4; pass += 1) {
    const ran = await runPendingJobs(ctx, {
      claim: () => claimNextJob(prisma, kinds) as Promise<ClaimedJob | null>,
      limit: remaining,
      ignoreMarketHours: flags.ignoreMarketHours,
      schedule,
    });
    remaining -= ran.processed;
    result.processed += ran.processed;
    result.failed += ran.failed;
    result.blocked = ran.blocked;
    if (ran.blocked || flags.noPost) break;

    const finished = await finishFetchedDays(since, replanned);
    if (!finished) break;
    since = new Date();
    postProcess.push(finished);
    if (finished.replan) {
      replanned = { from: finished.replan.from, to: finished.replan.to };
    }
    const added =
      (finished.replan?.enqueued ?? 0) +
      finished.history.enqueued +
      finished.retry.enqueued;
    if (added === 0 || remaining <= 0) break;
  }

  if (result.blocked) {
    throw new Error(
      `BLOCKED: ${ctx.circuit.reason ?? "TSETMC refused the crawler"}. ` +
        "Stop, tell the course mentor, then rerun with --resume-after-block once resolved.",
    );
  }

  printJson({
    command: "crawl",
    kinds,
    queued,
    ...result,
    postProcess,
    measurements: snapshot(ctx.metrics, await pendingJobCount(prisma, kinds)),
    registry: await registryCounts(prisma),
  });
}

type FinishedDays = {
  /** the offline half: raw -> Tick -> Candle, for the tick days this run stored */
  postProcess: PostProcessResult[] | null;
  /** the range the tick plan was refreshed over, and the work that added */
  replan: {
    from: string;
    to: string;
    planned: number;
    enqueued: number;
  } | null;
  /** histories queued for option contracts the registry has but no crawl ever fetched */
  history: { enqueued: number };
  /** contracts a discover day listed, attached to the underlying their own name names */
  link: { linked: number; unlinked: number };
  /** tick files the site answered empty for a day its daily bar says traded */
  retry: { enqueued: number };
};

/**
 * Finishes what a drain made visible. Three things happen here, all offline:
 *
 * - the stored tick files are cleaned and turned into candles (raw -> Tick -> Candle);
 * - the tick plan for the range is refreshed, because planning needs a daily bar to prove a
 *   contract traded on a day and the history that proves it may have landed only now;
 * - option contracts that still have no history at all (a discover day just listed them) get a
 *   daily job, which is what their own bars and ticks need before they can exist;
 * - those same contracts are attached to their underlying. Discover days list contracts without the
 *   underlying code, so this is the name-based pass; without it a crawl left 460 current contracts
 *   out of every page that groups by underlying.
 * - a tick file the site answered empty for while its own daily bar says the contract traded is
 *   queued again: that answer is transient (the same URL served the full history later), so it is
 *   worth one more ask before it is reported as a permanent mismatch.
 *
 * `clean` rewrites a whole range, so that step is scoped to the tick days this run stored
 * (`since`). The re-plan is idempotent (`skipDuplicates`), so it is safe to run over a wider range
 * and it returns 0 once the range is complete.
 */
async function finishFetchedDays(
  since: Date,
  previous: { from: string; to: string } | null,
): Promise<FinishedDays | null> {
  // Clean runs first: the retry step reads the QualityReports that clean writes, and running them
  // concurrently re-queued contract-days the clean in the same pass had just fixed. A failed
  // clean/candle rebuild must still leave the re-plan below running, or the histories this pass
  // fetched never become tick jobs and coverage stalls "partial" (docs/06).
  //
  // The tracker publishes the pace of the clean and candle stages so the UI can estimate when the
  // pass finishes. It is lazy (nothing is written until real work is named), and it is always
  // cleared in the finally — even when a stage throws — so the panel never shows a stale ETA.
  const runMaintenance = () =>
    Promise.all([
      replanTicks(since, previous),
      enqueueUnfetchedHistories(),
      linkInstruments(prisma, [], { onlyUnlinked: true }),
      requeueEmptyTickJobs(prisma),
    ]);
  const tracker = new PostProgressTracker((progress) =>
    writePostProgress(prisma, progress),
  );
  let postProcess: PostProcessResult[] | null;
  let maintenance: Awaited<ReturnType<typeof runMaintenance>>;
  try {
    ({ postProcess, maintenance } = await runDrainFinish(
      () => postProcessFetchedTicks(since, tracker),
      async () => {
        tracker.stage("maintenance");
        return runMaintenance();
      },
    ));
  } finally {
    await tracker.finish();
    await writePostProgress(prisma, null);
  }
  const [replan, history, link, retry] = maintenance;
  if (
    !postProcess &&
    !replan &&
    history.enqueued === 0 &&
    link.linked === 0 &&
    retry === 0
  )
    return null;
  return { postProcess, replan, history, link, retry: { enqueued: retry } };
}

/**
 * A discover day only enqueues identity jobs, so a contract listed today has a row and nothing else:
 * no bars to prove it traded and no ticks. Fetching its history is what makes it visible to the tick
 * plan and to the coverage table. `enqueueDailyJobs` skips keys that already exist, so a contract
 * whose job failed or is still queued is left alone and this cannot loop.
 */
async function enqueueUnfetchedHistories(): Promise<{ enqueued: number }> {
  const codes = (
    await prisma.instrument.findMany({
      where: { optionType: { not: null }, dailyBars: { none: {} } },
      select: { insCode: true },
    })
  ).map((row) => row.insCode);
  if (codes.length === 0) return { enqueued: 0 };
  return { enqueued: await enqueueDailyJobs(prisma, codes) };
}

async function postProcessFetchedTicks(
  since: Date,
  report?: PipelineReport,
): Promise<PostProcessResult[] | null> {
  const [dates, uncleaned] = await Promise.all([
    prisma.rawFile.aggregate({
      where: { kind: "TICKS", fetchedAt: { gte: since } },
      _min: { date: true },
      _max: { date: true },
    }),
    findUncleanedTickDays(prisma),
  ]);
  // The days this pass fetched, plus any day an earlier pass left uncleaned. Without the second
  // part, a stop between the last fetch and the drain strands that day: `since` only ever moves
  // forward, so no later run would look at those raw files again.
  const days =
    dates._min.date && dates._max.date
      ? eachYyyymmdd(
          formatYyyymmdd(dates._min.date),
          formatYyyymmdd(dates._max.date),
          false,
        )
      : [];
  if (days.length === 0 && uncleaned.length === 0) return null;
  const config = env();
  const pool = openPool(config.DATABASE_URL);
  try {
    return await postProcessDays(
      { prisma, pool, rawRoot: config.RAW_DATA_DIR },
      [...days, ...uncleaned],
      report,
    );
  } finally {
    await pool.end();
  }
}

/**
 * Heals the days an earlier run fetched but never cleaned — the usual way a stop lands is between
 * the last fetch and the queue draining. It runs once when the worker starts, so an empty queue is
 * no obstacle, and it is offline: no request leaves the machine, so the market-hours and schedule
 * guards do not apply.
 */
async function postProcessUncleaned(
  report?: PipelineReport,
): Promise<PostProcessResult[] | null> {
  const days = await findUncleanedTickDays(prisma);
  if (days.length === 0) return null;
  const config = env();
  const pool = openPool(config.DATABASE_URL);
  try {
    return await postProcessDays(
      { prisma, pool, rawRoot: config.RAW_DATA_DIR },
      days,
      report,
    );
  } finally {
    await pool.end();
  }
}

/**
 * The range to re-plan is what this run was actually asked for: the days of the tick and discover
 * jobs it finished, plus whatever the previous pass of the same run already covered. The accumulated
 * part matters — a later pass only finishes the few days its own work touched, while the history
 * fetched in between can prove trades on the older days of the range. It is pushed up to the newest
 * day the refreshed daily history proves, because a range queued in the morning names the days that
 * had traded then and today's session only becomes visible once the history lands.
 */
async function replanTicks(
  since: Date,
  previous: { from: string; to: string } | null,
): Promise<{
  from: string;
  to: string;
  planned: number;
  enqueued: number;
} | null> {
  const [ticks, discovers, newest] = await Promise.all([
    prisma.crawlJob.aggregate({
      where: { kind: "TICKS", finishedAt: { gte: since } },
      _min: { date: true },
      _max: { date: true },
    }),
    prisma.crawlJob.aggregate({
      where: { kind: "DISCOVER_DAY", finishedAt: { gte: since } },
      _min: { date: true },
      _max: { date: true },
    }),
    newestRefreshedTradingDay(since),
  ]);
  // `YYYYMMDD` sorts like a date, so the bounds need no parsing
  const days = [
    previous?.from,
    previous?.to,
    ticks._min.date && formatYyyymmdd(ticks._min.date),
    ticks._max.date && formatYyyymmdd(ticks._max.date),
    discovers._min.date && formatYyyymmdd(discovers._min.date),
    discovers._max.date && formatYyyymmdd(discovers._max.date),
    newest && formatYyyymmdd(newest),
  ].filter((day): day is string => Boolean(day));
  if (days.length === 0) return null;
  const from = days.reduce((low, day) => (day < low ? day : low));
  const to = days.reduce((high, day) => (day > high ? day : high));
  const plan = await planTickJobs(prisma, { from, to, dryRun: false });
  return { from, to, planned: plan.planned, enqueued: plan.enqueued };
}

/** The newest traded day among the contracts whose history this run refreshed. */
async function newestRefreshedTradingDay(since: Date): Promise<Date | null> {
  const rows = await prisma.$queryRaw<{ day: Date | null }[]>`
    SELECT max(b.date) AS day
    FROM "DailyBar" b
    WHERE b."tradeCount" > 0
      AND b."instrumentId" IN (
        SELECT i.id
        FROM "Instrument" i
        JOIN "CrawlJob" j ON j."insCode" = i."insCode"
        WHERE j.kind = 'DAILY_HISTORY'::"JobKind" AND j."finishedAt" >= ${since}
      )
  `;
  return rows[0]?.day ?? null;
}

async function cmdWork(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  const startedAt = new Date();
  assertDisk(config.RAW_DATA_DIR, config.MIN_FREE_DISK_GB);
  await resetStaleRunning(prisma);

  const { ctx } = makeLoopContext(flags);
  let stopping = false;
  const stop = () => {
    if (stopping) {
      process.stderr.write("\nforced stop\n");
      process.exit(130);
    }
    stopping = true;
    process.stdout.write("\nstopping after the job in flight\n");
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  let lastDrainAt = startedAt;
  let replanned: { from: string; to: string } | null = null;

  const result = await runWorker(ctx, {
    autostart: flags.autostart,
    intervalMs: config.WORKER_INTERVAL_MS,
    scheduleRaw: config.CRAWL_SCHEDULE,
    shouldStop: () => stopping,
    onStart: flags.noPost
      ? undefined
      : async () => {
          // A worker stopped mid-crawl leaves the days it had fetched uncleaned: the drain pass is
          // scoped to what it fetched itself. Repair them before the first claim, so a restart
          // finishes the day even when the queue is already empty. The tracker reports the pace of
          // this repair too, and is cleared in the finally so no stale ETA lingers after startup.
          const tracker = new PostProgressTracker((progress) =>
            writePostProgress(prisma, progress),
          );
          try {
            const cleaned = await postProcessUncleaned(tracker);
            if (cleaned)
              printJson({ command: "work", postProcessOnStart: cleaned });
          } finally {
            await tracker.finish();
            await writePostProgress(prisma, null);
          }
        },
    onQueueDrained: flags.noPost
      ? undefined
      : async () => {
          // A moving window: the next drain only processes what arrived since this one. Re-planning
          // may refill the queue, which the loop picks up on its next pass. The range it covered is
          // carried forward, so a later drain still re-plans the older days this worker touched.
          const since = lastDrainAt;
          lastDrainAt = new Date();
          const finished = await finishFetchedDays(since, replanned);
          if (!finished) return;
          if (finished.replan) {
            replanned = { from: finished.replan.from, to: finished.replan.to };
          }
          printJson({ command: "work", postProcess: finished });
        },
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

/**
 * Rebuild the database from the raw gzip store, offline (docs/00 constraint 2). `--reset` truncates
 * every table first, so this doubles as the disaster-recovery path after the database volume is
 * lost: the raw files on disk are the source of truth. No request leaves the machine, so the
 * market-hours and schedule guards do not apply.
 */
async function cmdIngest(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  mkdirSync(config.RAW_DATA_DIR, { recursive: true });
  if (flags.reset && !flags.dryRun) {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "Tick","Candle","QualityReport","DailyBar","RawFile","CrawlJob","Instrument","Underlying","CrawlControl" RESTART IDENTITY CASCADE',
    );
  }
  const pool = openPool(config.DATABASE_URL);
  try {
    const summary = await ingestRaw({
      prisma,
      pool,
      rawRoot: config.RAW_DATA_DIR,
      dryRun: flags.dryRun,
      onProgress: (stage, done, total) => {
        if (done === total || done % 1000 === 0) {
          process.stderr.write(`\r${stage}: ${done}/${total}   `);
        }
      },
    });
    if (!flags.dryRun) {
      // Discover enqueues identity jobs; ingest fulfils them offline, so drain them honestly.
      await prisma.crawlJob.updateMany({
        where: { status: { in: ["PENDING", "RUNNING"] } },
        data: { status: "DONE", finishedAt: new Date() },
      });
      process.stderr.write("\n");
    }
    printJson({
      command: "ingest",
      dryRun: flags.dryRun,
      reset: flags.reset,
      ...summary,
      registry: await registryCounts(prisma),
    });
  } finally {
    await pool.end();
  }
}

/** CLI dates are Gregorian `YYYY-MM-DD`; a typo must fail before a 254k-row query runs. */
function qualityDate(
  value: string | undefined,
  label: string,
): string | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new Error(`${label}: expected a Gregorian YYYY-MM-DD date`);
  }
  return value;
}

async function cmdQuality(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  const config = env();
  const from = qualityDate(flags.from, "--from");
  const to = qualityDate(flags.to, "--to");
  if (from && to && from > to) {
    throw new Error("--from must not be after --to");
  }
  const metrics = await collectQuality(prisma, {
    gapLimit: flags.limit ?? 2000,
    from,
    to,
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
    scope: metrics.scope,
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
    else if (flags.command === "ingest") await cmdIngest();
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
