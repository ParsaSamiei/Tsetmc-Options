import type { PostProgress, PostStage } from "@/lib/postProgress";

/**
 * What the pipeline tells the tracker as it works. Kept as a narrow interface so `pipeline.ts`
 * depends on the contract, not on the DB-writing implementation, and tests can pass a spy.
 */
export type PipelineReport = {
  /** named once, before any work: total clean files and total candle steps across all runs */
  setTotals(cleanFiles: number, candleSteps: number): void;
  /** entering a stage; the tracker banks the elapsed time into the stage being left */
  stage(next: PostStage): void;
  /** one raw tick file finished cleaning */
  cleanFile(): void;
  /** one timeframe finished rebuilding for one day-run */
  candleStep(): void;
};

const FLUSH_EVERY_MS = 2_000;

/**
 * Accumulates post-processing progress and publishes it to the control row at most every couple of
 * seconds (the status page polls every 5 s, so a finer write rate would be wasted DB churn). Active
 * milliseconds are banked per stage on every transition, so interleaved runs — clean A, candles A,
 * clean B, candles B — cannot distort a stage's pace. The sink is fire-and-forget: a failed write
 * must never interrupt the offline rebuild it is only reporting on.
 */
export class PostProgressTracker implements PipelineReport {
  private readonly progress: PostProgress;
  private stageSince: number;
  private lastFlush = 0;
  /** nothing is published until setTotals names real work, so a no-op drain stays invisible */
  private active = false;
  /** writes are chained so they land in call order and a slow one never drops the next */
  private pending: Promise<void> = Promise.resolve();

  constructor(
    private readonly sink: (progress: PostProgress | null) => Promise<void>,
    private readonly clock: () => number = Date.now,
  ) {
    const iso = new Date(this.clock()).toISOString();
    this.progress = {
      startedAt: iso,
      stage: "clean",
      clean: { done: 0, total: 0, ms: 0 },
      candles: { done: 0, total: 0, ms: 0 },
      updatedAt: iso,
    };
    this.stageSince = this.clock();
  }

  setTotals(cleanFiles: number, candleSteps: number): void {
    this.progress.clean.total = cleanFiles;
    this.progress.candles.total = candleSteps;
    this.active = true;
    // Start the pace clock when the work is named, not when the tracker was constructed: the
    // file-count queries that run in between are not cleaning.
    this.stageSince = this.clock();
    this.flush(true);
  }

  stage(next: PostStage): void {
    this.bankElapsed();
    this.progress.stage = next;
    this.flush(true);
  }

  cleanFile(): void {
    this.progress.clean.done += 1;
    this.flush(false);
  }

  candleStep(): void {
    this.progress.candles.done += 1;
    this.flush(false);
  }

  /** Bank the final slice of time, publish it, and resolve once every queued write has landed. */
  async finish(): Promise<void> {
    this.bankElapsed();
    this.flush(true);
    await this.pending;
  }

  private bankElapsed(): void {
    const now = this.clock();
    const elapsed = Math.max(0, now - this.stageSince);
    // Only the two measured stages accumulate pace; "maintenance" is a short tail with no ETA.
    if (this.progress.stage === "clean" || this.progress.stage === "candles") {
      this.progress[this.progress.stage].ms += elapsed;
    }
    this.stageSince = now;
  }

  private flush(force: boolean): void {
    if (!this.active) return;
    const now = this.clock();
    if (!force && now - this.lastFlush < FLUSH_EVERY_MS) return;
    this.lastFlush = now;
    this.progress.updatedAt = new Date(now).toISOString();
    const snapshot: PostProgress = {
      ...this.progress,
      clean: { ...this.progress.clean },
      candles: { ...this.progress.candles },
    };
    this.pending = this.pending
      .then(() => this.sink(snapshot))
      .catch(() => undefined);
  }
}
