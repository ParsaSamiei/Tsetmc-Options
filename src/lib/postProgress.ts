/**
 * Progress of one offline post-processing pass (raw -> Tick -> Candle), shared by the worker that
 * writes it into `CrawlControl.postProgress` and the status API that reads it. The worker and the
 * web app are separate processes, so the JSON column is the only channel between them (docs/04).
 *
 * Units differ per stage: `clean` counts raw tick files, `candles` counts rebuild steps (one per
 * timeframe per contiguous day-run). `ms` is the active processing time of the stage summed across
 * runs, so interleaved runs (clean run A, candles run A, clean run B, ...) cannot distort the pace.
 */
export type PostStage = "clean" | "candles" | "maintenance";

export type StageProgress = {
  done: number;
  total: number;
  /** active milliseconds spent in this stage so far */
  ms: number;
};

export type PostProgress = {
  /** ISO instant the whole pass began */
  startedAt: string;
  stage: PostStage;
  clean: StageProgress;
  candles: StageProgress;
  /** ISO instant of the last worker flush; a stale one means the worker died mid-pass */
  updatedAt: string;
};

const STAGES: PostStage[] = ["clean", "candles", "maintenance"];

function isStageProgress(value: unknown): value is StageProgress {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.done === "number" &&
    Number.isFinite(row.done) &&
    row.done >= 0 &&
    typeof row.total === "number" &&
    Number.isFinite(row.total) &&
    row.total >= 0 &&
    typeof row.ms === "number" &&
    Number.isFinite(row.ms) &&
    row.ms >= 0
  );
}

/** The column is untyped JSON; anything malformed reads as "no progress", never as a crash. */
export function parsePostProgress(value: unknown): PostProgress | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.startedAt !== "string" ||
    typeof row.updatedAt !== "string" ||
    !STAGES.includes(row.stage as PostStage) ||
    !isStageProgress(row.clean) ||
    !isStageProgress(row.candles)
  ) {
    return null;
  }
  return {
    startedAt: row.startedAt,
    stage: row.stage as PostStage,
    clean: row.clean,
    candles: row.candles,
    updatedAt: row.updatedAt,
  };
}

/**
 * Pace-based estimate: remaining units × observed milliseconds per unit. Returns null while the
 * stage has no completed unit to measure (an honest "unknown", not a guessed number) and 0 once it
 * is complete. A single candle step is one SQL statement, so its pace is only known after the first
 * step of the same pass finishes — the estimate improves as the pass runs.
 */
export function stageEtaSec(stage: StageProgress): number | null {
  if (stage.total <= 0 || stage.done <= 0 || stage.ms <= 0) return null;
  const remaining = stage.total - stage.done;
  if (remaining <= 0) return 0;
  return Math.round((remaining * stage.ms) / stage.done / 1000);
}

export type PostEta = {
  clean: number | null;
  candles: number | null;
  /** sum of the remaining stages, only when every unfinished stage has a measured pace */
  total: number | null;
};

export function stageComplete(stage: StageProgress): boolean {
  return stage.total > 0 && stage.done >= stage.total;
}

export function postEtaSec(progress: PostProgress): PostEta {
  const clean = stageEtaSec(progress.clean);
  const candles = stageEtaSec(progress.candles);
  const total =
    (clean !== null || stageComplete(progress.clean)) &&
    (candles !== null || stageComplete(progress.candles))
      ? (clean ?? 0) + (candles ?? 0)
      : null;
  return { clean, candles, total };
}
