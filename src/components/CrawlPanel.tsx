"use client";

import { useCallback, useEffect, useState } from "react";
import { DataTable, type Column } from "@/components/DataTable";
import { CoveragePanel } from "@/components/CoveragePanel";
import { EnqueueForm } from "@/components/EnqueueForm";
import { Button, ErrorState } from "@/components/States";
import { Skeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";
import {
  formatDuration,
  formatJalali,
  formatNumber,
  formatTehranTime,
} from "@/lib/time";

/**
 * Declared locally on purpose: `@/lib/queries/crawlStatus` reaches for `node:fs` and Prisma, and a
 * client component must not pull either of them into the browser bundle.
 */
type Status = {
  control: {
    desiredState: "RUNNING" | "PAUSED";
    workerState: string | null;
    currentJobKey: string | null;
    heartbeatAt: string | null;
    workerAlive: boolean;
    blocked: boolean;
    blockedReason: string | null;
    kinds: string[];
    postProgress: {
      stage: "clean" | "candles" | "maintenance";
      startedAt: string;
      updatedAt: string;
      clean: { done: number; total: number };
      candles: { done: number; total: number };
      eta: {
        clean: number | null;
        candles: number | null;
        total: number | null;
      };
    } | null;
  } | null;
  crawlProgress: {
    windowMinutes: number;
    kinds: {
      kind: string;
      done: number;
      remaining: number;
      total: number;
      ratePerMinute: number;
      etaSec: number | null;
    }[];
    etaSec: number | null;
    dateFrom: string | null;
    dateTo: string | null;
  } | null;
  queue: { kind: string; status: string; count: number }[];
  pending: number;
  rate: {
    requestsPerMinute: number;
    avgBytesPerResponse: number;
    etaHours: number | null;
    lastRequestAt: string | null;
    windowSize: number;
  };
  schedule: { raw: string; windows: string[]; marketHoursBlackout: string };
  disk: { dir: string; freeGb: number; minFreeGb: number };
  recentFailures: {
    key: string;
    kind: string;
    httpStatus: number | null;
    lastError: string | null;
    attempts: number;
    finishedAt: string | null;
  }[];
  guard: { tehranMarketHours: boolean; tehranNow: string };
};

type Action = "start" | "pause" | "clear-block";

const POLL_MS = 5_000;

/** The crawler reports its windows as ASCII clock ranges; every digit shown to the user is Persian. */
function faDigits(text: string): string {
  return text.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function workerStateLabel(state: string | null): string {
  switch (state) {
    case "RUNNING":
      return fa.crawl.running;
    case "PAUSED":
      return fa.crawl.paused;
    case "BLOCKED":
      return fa.crawl.blocked;
    case "DISK_LOW":
      return fa.crawl.diskLow;
    case "IDLE_MARKET_HOURS":
      return fa.crawl.waitingMarket;
    case "IDLE_SCHEDULE":
      return fa.crawl.waitingSchedule;
    case "POST_PROCESSING":
      return fa.crawl.postProcessing;
    case "IDLE_QUEUE":
      return fa.crawl.idle;
    default:
      return fa.crawl.workerDead;
  }
}

function kindLabel(kind: string): string {
  const table = fa.crawl.kinds as Record<string, string>;
  return table[kind] ?? kind;
}

function statusLabel(status: string): string {
  const table = fa.crawl.statuses as Record<string, string>;
  return table[status] ?? status;
}

/**
 * `min-w-0` lets the cell shrink inside the grid instead of being pushed wide by its content;
 * `ltr` renders long ASCII tokens (job keys) left-to-right and breakable so they wrap inside the
 * cell on phones rather than overflowing the page.
 */
function Measure({
  label,
  value,
  ltr = false,
}: {
  label: string;
  value: string;
  ltr?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-text-muted text-xs leading-[18px]">{label}</dt>
      <dd
        dir={ltr ? "ltr" : undefined}
        className={
          ltr
            ? "text-text mt-1 text-start text-[13px] leading-[20px] font-medium break-all tabular-nums"
            : "text-text mt-1 text-[20px] leading-[28px] font-medium tabular-nums"
        }
      >
        {value}
      </dd>
    </div>
  );
}

const queueColumns: Column<{ kind: string; status: string; count: number }>[] =
  [
    {
      key: "kind",
      header: fa.crawl.jobKind,
      cell: (row) => kindLabel(row.kind),
    },
    {
      key: "status",
      header: fa.crawl.jobStatus,
      cell: (row) => statusLabel(row.status),
    },
    {
      key: "count",
      header: fa.crawl.jobCount,
      numeric: true,
      cell: (row) => formatNumber(row.count),
    },
  ];

const failureColumns: Column<Status["recentFailures"][number]>[] = [
  { key: "key", header: fa.crawl.jobKey, cell: (row) => row.key },
  {
    key: "kind",
    header: fa.crawl.jobKind,
    cell: (row) => kindLabel(row.kind),
    hideBelow: "md",
  },
  {
    key: "httpStatus",
    header: fa.crawl.httpStatus,
    numeric: true,
    cell: (row) =>
      row.httpStatus === null ? "—" : formatNumber(row.httpStatus),
    hideBelow: "sm",
  },
  {
    key: "attempts",
    header: fa.crawl.attempts,
    numeric: true,
    cell: (row) => formatNumber(row.attempts),
    hideBelow: "lg",
  },
  { key: "error", header: fa.crawl.error, cell: (row) => row.lastError ?? "—" },
];

type PostProgress = NonNullable<NonNullable<Status["control"]>["postProgress"]>;

const STAGE_LABELS: Record<PostProgress["stage"], string> = {
  clean: fa.crawl.postStageClean,
  candles: fa.crawl.postStageCandles,
  maintenance: fa.crawl.postStageMaintenance,
};

/** null is an honest "not measured yet"; a completed stage reads "done", not "۰ ثانیه". */
function etaLabel(sec: number | null, complete: boolean): string {
  if (complete) return fa.crawl.postEtaDone;
  if (sec === null) return fa.crawl.postEtaUnknown;
  return formatDuration(sec);
}

function StageBar({
  label,
  unit,
  done,
  total,
  etaSec,
  active,
  hint,
}: {
  label: string;
  unit: string;
  done: number;
  total: number;
  etaSec: number | null;
  active: boolean;
  hint?: string;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const complete = total > 0 && done >= total;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span
          className={`text-sm leading-[22px] ${
            active ? "text-accent font-medium" : "text-text"
          }`}
        >
          {label}
        </span>
        <span className="text-text-muted text-xs leading-[18px] tabular-nums">
          {formatNumber(done)} {fa.units.of} {formatNumber(total)} {unit}
        </span>
      </div>
      <div
        dir="ltr"
        role="progressbar"
        aria-label={label}
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={total}
        className="bg-surface-raised mt-2 h-2 w-full overflow-hidden rounded-full"
      >
        <div
          className="bg-accent h-full rounded-full transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <span className="text-text-muted text-xs leading-[18px]">
          {fa.crawl.postEta}
        </span>
        <span className="text-text text-xs leading-[18px] tabular-nums">
          {etaLabel(etaSec, complete)}
        </span>
      </div>
      {hint ? (
        <p className="text-text-muted mt-1 text-xs leading-[18px] tabular-nums">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The offline clean/candle rebuild reports its pace into the control row; this turns that into two
 * progress bars and a pace-based ETA. It only renders while a pass is actually running (the worker
 * clears the column when the pass ends), and it says "unknown" rather than guessing until a stage
 * has finished its first unit.
 */
function PostProgressSection({
  progress,
  workerAlive,
}: {
  progress: PostProgress;
  workerAlive: boolean;
}) {
  const cleanComplete =
    progress.clean.total > 0 && progress.clean.done >= progress.clean.total;
  const candlesComplete =
    progress.candles.total > 0 &&
    progress.candles.done >= progress.candles.total;

  let overall: string;
  if (progress.stage === "maintenance") {
    // The measured stages are done; what remains is the short un-estimated maintenance tail.
    overall = fa.crawl.postStageMaintenance;
  } else if (cleanComplete && candlesComplete) {
    overall = fa.crawl.postEtaDone;
  } else {
    overall = etaLabel(progress.eta.total, false);
  }

  return (
    <section className="border-border bg-surface rounded-panel border p-4">
      <h2 className="text-text text-[20px] leading-[28px] font-medium">
        {fa.crawl.postProgressTitle}
      </h2>
      <p className="text-text-muted mt-1 text-sm leading-[22px]">
        {fa.crawl.postProgressIntro}
      </p>

      {!workerAlive ? (
        <p role="alert" className="text-warn mt-3 text-sm leading-[22px]">
          {fa.crawl.postStale}
        </p>
      ) : null}

      <p className="text-text mt-4 text-sm leading-[22px]">
        {fa.crawl.postStageNow}:{" "}
        <span className="text-accent font-medium">
          {STAGE_LABELS[progress.stage]}
        </span>
      </p>

      <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
        <StageBar
          label={fa.crawl.postStageClean}
          unit={fa.crawl.postFiles}
          done={progress.clean.done}
          total={progress.clean.total}
          etaSec={progress.eta.clean}
          active={progress.stage === "clean"}
        />
        <StageBar
          label={fa.crawl.postStageCandles}
          unit={fa.crawl.postSteps}
          done={progress.candles.done}
          total={progress.candles.total}
          etaSec={progress.eta.candles}
          active={progress.stage === "candles"}
        />
      </div>

      <dl className="border-border mt-5 grid grid-cols-1 gap-x-6 gap-y-4 border-t pt-4 sm:grid-cols-3">
        <Measure label={fa.crawl.postTotalEta} value={overall} />
        <Measure
          label={fa.crawl.postStartedAt}
          value={formatTehranTime(new Date(progress.startedAt))}
        />
        <Measure
          label={fa.crawl.postUpdatedAt}
          value={formatTehranTime(new Date(progress.updatedAt))}
        />
      </dl>

      <p className="text-text-muted mt-4 text-xs leading-[18px]">
        {fa.crawl.postPaceNote}
      </p>
    </section>
  );
}

type CrawlProgress = NonNullable<Status["crawlProgress"]>;

/**
 * Per-kind fetch progress: how many jobs of each kind are done versus still open, and how long the
 * remainder takes at that kind's observed request rate. Derived from the queue and the crawl-log
 * tail, so it is live without any worker cooperation; a kind with open jobs but no recent
 * completion shows "unknown" rather than a guess.
 */
function CrawlProgressSection({ progress }: { progress: CrawlProgress }) {
  const overallComplete = progress.kinds.every((row) => row.remaining === 0);
  const overall = overallComplete
    ? fa.crawl.postEtaDone
    : etaLabel(progress.etaSec, false);
  return (
    <section className="border-border bg-surface rounded-panel border p-4">
      <h2 className="text-text text-[20px] leading-[28px] font-medium">
        {fa.crawl.crawlProgressTitle}
      </h2>
      <p className="text-text-muted mt-1 text-sm leading-[22px]">
        {fa.crawl.crawlProgressIntro}
      </p>

      {progress.dateFrom && progress.dateTo ? (
        <p className="text-text mt-3 text-sm leading-[22px]">
          {fa.crawl.crawlSpan}:{" "}
          <span className="text-accent font-medium tabular-nums">
            {fa.units.of} <bdi>{formatJalali(new Date(progress.dateFrom))}</bdi>
            {progress.dateFrom !== progress.dateTo ? (
              <>
                {" "}
                {fa.crawl.crawlSpanTo}{" "}
                <bdi>{formatJalali(new Date(progress.dateTo))}</bdi>
              </>
            ) : null}
          </span>
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
        {progress.kinds.map((row) => (
          <StageBar
            key={row.kind}
            label={kindLabel(row.kind)}
            unit={fa.crawl.crawlJobUnit}
            done={row.done}
            total={row.total}
            etaSec={row.etaSec}
            active={row.remaining > 0}
            hint={
              row.remaining > 0 && row.ratePerMinute > 0
                ? `${formatNumber(row.ratePerMinute)} ${fa.units.requestsPerMinute}`
                : undefined
            }
          />
        ))}
      </div>

      <dl className="border-border mt-5 grid grid-cols-1 gap-x-6 gap-y-4 border-t pt-4 sm:grid-cols-2">
        <Measure label={fa.crawl.postTotalEta} value={overall} />
        <Measure
          label={fa.crawl.crawlWindow}
          value={`${formatNumber(progress.windowMinutes)} ${fa.units.minutes}`}
        />
      </dl>

      <p className="text-text-muted mt-4 text-xs leading-[18px]">
        {fa.crawl.crawlPaceNote}
      </p>
    </section>
  );
}

export function CrawlPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const [pendingAction, setPendingAction] = useState<Action | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/crawl/status", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      setStatus((await response.json()) as Status);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function act(action: Action) {
    // Optimistic: the button flips now and rolls back if the write fails (docs/08).
    const previous = status;
    if (previous?.control && action !== "clear-block") {
      setStatus({
        ...previous,
        control: {
          ...previous.control,
          desiredState: action === "start" ? "RUNNING" : "PAUSED",
        },
      });
    }
    setPendingAction(action);
    setActionError(null);
    try {
      const response = await fetch("/api/crawl/control", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          action === "clear-block" ? { action, confirm: true } : { action },
        ),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? String(response.status));
      }
      setConfirmingClear(false);
    } catch (cause) {
      if (previous) setStatus(previous);
      setActionError(
        cause instanceof Error && cause.message.length < 200
          ? cause.message
          : fa.crawl.actionError,
      );
    } finally {
      setPendingAction(null);
    }
  }

  if (!status) {
    if (failed) {
      return (
        <ErrorState
          message={fa.loadError}
          action={
            <Button type="button" variant="primary" onClick={load}>
              {fa.retry}
            </Button>
          }
        />
      );
    }
    return (
      <div className="grid grid-cols-1 gap-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  const control = status.control;
  const workerAlive = control?.workerAlive ?? false;
  const blocked = control?.blocked ?? false;
  const canAct = workerAlive;
  const busy = pendingAction !== null;

  return (
    <div className="grid grid-cols-1 gap-6">
      {blocked ? (
        <div role="alert" className="border-danger rounded-panel border p-4">
          <p className="text-danger text-sm leading-[22px] font-medium">
            {fa.crawl.blocked}
          </p>
          <p className="text-text mt-1 text-sm leading-[22px]">
            {fa.crawl.blockedReason}: {control?.blockedReason ?? "—"}
          </p>
        </div>
      ) : null}

      {!workerAlive && status.pending > 0 ? (
        <div role="status" className="border-warn rounded-panel border p-4">
          <p className="text-warn text-sm leading-[22px] font-medium">
            {fa.crawl.workerDead}
          </p>
          <p className="text-text mt-1 text-sm leading-[22px]">
            {formatNumber(status.pending)} {fa.crawl.pendingJobs} ·{" "}
            {fa.crawl.workerDownHint}
          </p>
          <p
            dir="ltr"
            className="text-text-muted mt-2 text-start text-xs leading-[18px]"
          >
            npm run dev — npm run crawler -- work
          </p>
        </div>
      ) : null}

      <section className="border-border bg-surface rounded-panel border p-4">
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.crawl.worker}
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          <Measure
            label={fa.crawl.worker}
            value={
              workerAlive
                ? workerStateLabel(control?.workerState ?? null)
                : fa.crawl.workerDead
            }
          />
          <Measure
            label={fa.crawl.desiredState}
            value={
              control
                ? control.desiredState === "RUNNING"
                  ? fa.crawl.running
                  : fa.crawl.paused
                : fa.crawl.idle
            }
          />
          <Measure
            label={fa.crawl.lastHeartbeat}
            value={
              control?.heartbeatAt
                ? formatTehranTime(new Date(control.heartbeatAt))
                : "—"
            }
          />
          <Measure
            label={fa.crawl.currentJob}
            ltr
            value={
              workerAlive ? (control?.currentJobKey ?? fa.crawl.idle) : "—"
            }
          />
        </dl>
        <p className="text-text-muted mt-4 text-xs leading-[18px]">
          {fa.crawl.refreshNote}
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          {control?.desiredState === "RUNNING" ? (
            <Button
              type="button"
              onClick={() => act("pause")}
              disabled={!canAct || busy}
            >
              {pendingAction === "pause" ? fa.loading : fa.crawl.pause}
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              onClick={() => act("start")}
              disabled={!canAct || busy}
            >
              {pendingAction === "start" ? fa.loading : fa.crawl.start}
            </Button>
          )}
          {blocked ? (
            <Button
              type="button"
              onClick={() => setConfirmingClear(true)}
              disabled={!canAct || busy}
            >
              {fa.crawl.clearBlock}
            </Button>
          ) : null}
        </div>
        {!canAct ? (
          <p className="text-text-muted mt-3 text-xs leading-[18px]">
            {fa.crawl.actionsNeedWorker}
          </p>
        ) : null}
        {actionError ? (
          <p className="text-danger mt-3 text-sm leading-[22px]" role="alert">
            {actionError}
          </p>
        ) : null}

        {confirmingClear ? (
          <div
            role="alertdialog"
            aria-modal="true"
            className="border-border bg-surface-raised rounded-panel mt-4 border p-4"
          >
            <p className="text-text text-sm leading-[22px]">
              {fa.crawl.confirmClear}
            </p>
            <div className="mt-3 flex gap-3">
              <Button
                type="button"
                variant="primary"
                onClick={() => act("clear-block")}
                disabled={busy}
              >
                {pendingAction === "clear-block"
                  ? fa.loading
                  : fa.crawl.clearBlock}
              </Button>
              <Button type="button" onClick={() => setConfirmingClear(false)}>
                {fa.nav.close}
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {status.crawlProgress ? (
        <CrawlProgressSection progress={status.crawlProgress} />
      ) : null}

      {control?.postProgress ? (
        <PostProgressSection
          progress={control.postProgress}
          workerAlive={workerAlive}
        />
      ) : null}

      <EnqueueForm onEnqueued={load} />

      <CoveragePanel />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section>
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.crawl.queue}
          </h2>
          <div className="mt-3">
            {status.queue.length === 0 ? (
              <p className="text-text-muted text-sm leading-[22px]">
                {fa.crawl.queueEmpty}
              </p>
            ) : (
              <DataTable
                columns={queueColumns}
                rows={status.queue}
                caption={fa.crawl.queue}
              />
            )}
          </div>
        </section>

        <section>
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.crawl.rate}
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4">
            <Measure
              label={fa.units.requestsPerMinute}
              value={formatNumber(status.rate.requestsPerMinute)}
            />
            <Measure
              label={fa.crawl.eta}
              value={
                status.pending === 0 || status.rate.etaHours === null
                  ? "—"
                  : `${formatNumber(Math.round(status.rate.etaHours))} ${fa.units.hours}`
              }
            />
            <Measure
              label={fa.crawl.lastRequest}
              value={
                status.rate.lastRequestAt
                  ? formatTehranTime(new Date(status.rate.lastRequestAt))
                  : "—"
              }
            />
            <Measure
              label={fa.crawl.pendingJobs}
              value={formatNumber(status.pending)}
            />
          </dl>
          <p className="text-text-muted mt-3 text-xs leading-[18px]">
            {fa.crawl.avgBytes} {formatNumber(status.rate.avgBytesPerResponse)}{" "}
            {fa.units.bytes}
          </p>
          <p className="text-text-muted mt-1 text-xs leading-[18px]">
            {fa.crawl.tehranNow} {status.guard.tehranNow}
          </p>
          {status.guard.tehranMarketHours ? (
            <p className="text-warn mt-1 text-xs leading-[18px]">
              {fa.crawl.inMarketHours}
            </p>
          ) : null}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section>
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.crawl.schedule}
          </h2>
          <ul className="text-text mt-3 grid grid-cols-1 gap-1 text-sm leading-[22px] tabular-nums">
            {status.schedule.raw.trim() === "" ? (
              <li>{fa.crawl.scheduleAlways}</li>
            ) : (
              status.schedule.windows.map((window) => (
                <li key={window}>
                  <span dir="ltr">{faDigits(window)}</span>
                </li>
              ))
            )}
          </ul>
          <p className="text-text-muted mt-3 text-xs leading-[18px]">
            {fa.crawl.marketBlackout}
          </p>
        </section>

        <section>
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.crawl.disk}
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4">
            <Measure
              label={fa.crawl.disk}
              value={`${formatNumber(status.disk.freeGb)} ${fa.units.gb}`}
            />
            <Measure
              label={fa.crawl.minFreeGb}
              value={`${formatNumber(status.disk.minFreeGb)} ${fa.units.gb}`}
            />
          </dl>
        </section>
      </div>

      <section>
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.crawl.failures}
        </h2>
        <div className="mt-3">
          {status.recentFailures.length === 0 ? (
            <p className="text-text-muted text-sm leading-[22px]">
              {fa.crawl.noFailures}
            </p>
          ) : (
            <DataTable
              columns={failureColumns}
              rows={status.recentFailures}
              caption={fa.crawl.failures}
            />
          )}
        </div>
      </section>
    </div>
  );
}
