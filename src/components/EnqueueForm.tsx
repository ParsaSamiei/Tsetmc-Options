"use client";

import { useState } from "react";
import { Button } from "@/components/States";
import { JalaliDateField } from "@/components/JalaliDateField";
import { fa } from "@/lib/fa";
import { formatJalali, formatNumber } from "@/lib/time";

const LABEL = "text-text-muted block text-xs leading-[18px]";

type Kind = "DISCOVER_DAY" | "DAILY_HISTORY" | "TICKS";

const KINDS: { kind: Kind; hint: string }[] = [
  { kind: "DISCOVER_DAY", hint: fa.crawl.kindDiscoverHint },
  { kind: "DAILY_HISTORY", hint: fa.crawl.kindDailyHint },
  { kind: "TICKS", hint: fa.crawl.kindTicksHint },
];

type Preview = {
  preview: boolean;
  counts: Record<Kind, number>;
  total: number;
  eta: {
    jobCount: number;
    reqPerSec: number;
    hours: number;
    daysAtHoursPerDay: number;
    hoursPerDay: number;
  };
  pending: number;
  /** the day range the server actually queued, which a `days` preset resolves for us */
  range?: { from: string; to: string };
  /** daily-history jobs that had already finished and were re-queued for a refresh */
  refreshed?: number;
  details?: string[];
  error?: string;
};

const PRESETS = [5, 10, 30];

function kindName(kind: Kind): string {
  return fa.crawl.kinds[kind];
}

/** The label the queue cost is worth in words: hours, and days once it is more than a day of running. */
function etaLabel(preview: Preview): string {
  const { hours, daysAtHoursPerDay, hoursPerDay, jobCount } = preview.eta;
  if (preview.total === 0) return "—";
  // `crawlEta` rounds to one decimal, so a short range reports 0 hours rather than minutes.
  if (hours < 1) {
    const minutes = Math.max(
      1,
      Math.round(jobCount / (preview.eta.reqPerSec * 60)),
    );
    // A handful of jobs is not worth a fake-precise minute count.
    return jobCount <= 20
      ? fa.crawl.enqueueUnderHour
      : `${formatNumber(minutes)} ${fa.units.minutes}`;
  }
  if (hours < hoursPerDay)
    return `${formatNumber(Math.round(hours))} ${fa.units.hours}`;
  return `${formatNumber(Math.round(daysAtHoursPerDay))} ${fa.units.days} ${fa.units.of} ${formatNumber(hoursPerDay)} ${fa.units.hours}`;
}

export function EnqueueForm({ onEnqueued }: { onEnqueued?: () => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  // Presets clear the two date fields, which are uncontrolled selects inside `JalaliDateField`.
  const [reset, setReset] = useState(0);
  const [days, setDays] = useState<number | null>(null);
  const [selected, setSelected] = useState<Kind[]>([
    "DISCOVER_DAY",
    "DAILY_HISTORY",
    "TICKS",
  ]);
  const [busy, setBusy] = useState<"preview" | "write" | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ready = (days !== null || from !== "") && selected.length > 0;

  async function send(confirm: boolean, dayCount = days) {
    setBusy(confirm ? "write" : "preview");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/crawl/enqueue", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kinds: selected,
          ...(dayCount ? { days: dayCount } : { from, ...(to ? { to } : {}) }),
          ...(confirm ? { confirm: true } : {}),
        }),
      });
      const body = (await response.json()) as Preview;
      if (!response.ok) {
        // Only the Persian `details` reach the user; a raw `error` string is an API message.
        setError(body.details?.[0] ?? fa.crawl.enqueueError);
        setPreview(null);
        return;
      }
      setPreview(body);
      if (confirm) {
        setMessage(fa.crawl.enqueueDone);
        onEnqueued?.();
      }
    } catch {
      setError(fa.crawl.enqueueError);
      setPreview(null);
    } finally {
      setBusy(null);
    }
  }

  function toggle(kind: Kind) {
    setPreview(null);
    setSelected((current) =>
      current.includes(kind)
        ? current.filter((value) => value !== kind)
        : [...current, kind],
    );
  }

  return (
    <section className="border-border bg-surface rounded-panel border p-4">
      <h2 className="text-text text-[20px] leading-[28px] font-medium">
        {fa.crawl.enqueueTitle}
      </h2>
      <p className="text-text-muted mt-2 max-w-[46rem] text-sm leading-[22px]">
        {fa.crawl.enqueueIntro}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-[32rem]">
        <div>
          <span className={LABEL}>{fa.crawl.fromLabel}</span>
          <JalaliDateField
            key={`from-${reset}`}
            label={fa.crawl.fromLabel}
            onChange={(iso) => {
              setFrom(iso ?? "");
              setDays(null);
              setPreview(null);
            }}
          />
        </div>
        <div>
          <span className={LABEL}>{fa.crawl.toLabel}</span>
          <JalaliDateField
            key={`to-${reset}`}
            label={fa.crawl.toLabel}
            onChange={(iso) => {
              setTo(iso ?? "");
              setDays(null);
              setPreview(null);
            }}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className="text-text-muted text-xs leading-[18px]">
          {fa.crawl.enqueuePreset}
        </span>
        {PRESETS.map((count) => (
          <Button
            key={count}
            type="button"
            variant={days === count ? "primary" : "secondary"}
            onClick={() => {
              setDays(count);
              setFrom("");
              setTo("");
              setReset((value) => value + 1);
              void send(false, count);
            }}
            disabled={busy !== null}
          >
            {`${formatNumber(count)} ${fa.crawl.enqueueDays}`}
          </Button>
        ))}
      </div>
      <p className="text-text-muted mt-2 text-xs leading-[18px]">
        {fa.crawl.enqueuePresetHint}
      </p>

      <fieldset className="mt-4">
        <legend className={LABEL}>{fa.crawl.jobKind}</legend>
        <div className="mt-2 grid grid-cols-1 gap-3">
          {KINDS.map(({ kind, hint }) => (
            <label
              key={kind}
              className="text-text block cursor-pointer text-sm leading-[22px]"
            >
              <span className="flex items-center gap-2">
                <input
                  className="accent-accent size-4"
                  type="checkbox"
                  checked={selected.includes(kind)}
                  onChange={() => toggle(kind)}
                />
                {kindName(kind)}
              </span>
              <span className="text-text-muted ms-6 block text-xs leading-[18px]">
                {hint}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={() => send(false)}
          disabled={!ready || busy !== null}
        >
          {busy === "preview" ? fa.loading : fa.crawl.preview}
        </Button>
      </div>

      {preview && preview.preview ? (
        <div
          role="status"
          aria-live="polite"
          className="border-border rounded-panel mt-4 border p-4"
        >
          <p className="text-text-muted text-xs leading-[18px]">
            {fa.crawl.enqueueCounts}
          </p>
          <ul className="text-text mt-2 grid grid-cols-1 gap-1 text-sm leading-[22px] tabular-nums">
            {(Object.keys(preview.counts) as Kind[])
              .filter((kind) => selected.includes(kind))
              .map((kind) => (
                <li key={kind} className="flex justify-between gap-4">
                  <span>{kindName(kind)}</span>
                  <span>{formatNumber(preview.counts[kind])}</span>
                </li>
              ))}
            <li className="text-text border-border mt-2 flex justify-between gap-4 border-t pt-2 font-medium">
              <span>{fa.crawl.enqueueTotal}</span>
              <span>{formatNumber(preview.total)}</span>
            </li>
          </ul>
          {preview.range ? (
            <p className="text-text-muted mt-3 text-xs leading-[18px]">
              {fa.crawl.enqueueRangeLabel}:{" "}
              <span className="tabular-nums">
                {formatJalali(new Date(`${preview.range.from}T12:00:00Z`))} تا{" "}
                {formatJalali(new Date(`${preview.range.to}T12:00:00Z`))}
              </span>
            </p>
          ) : null}
          <p className="text-text-muted mt-3 text-xs leading-[18px]">
            {fa.crawl.enqueueEta}: {etaLabel(preview)}
          </p>
          <p className="text-text-muted mt-1 text-xs leading-[18px]">
            {/* In a preview nothing was written yet, so this count is the queue as it stands. */}
            {fa.crawl.enqueuePendingNow}: {formatNumber(preview.pending)}
          </p>
          {selected.includes("TICKS") ? (
            // The plan is a snapshot of the daily bars that exist now; the crawl re-plans after
            // the history in the same queue lands, so the total the user sees here is a floor.
            <p className="text-text-muted mt-1 text-xs leading-[18px]">
              {fa.crawl.enqueueTicksNote}
            </p>
          ) : null}
          <div className="mt-3">
            <Button
              type="button"
              variant="primary"
              onClick={() => send(true)}
              disabled={busy !== null || preview.total === 0}
            >
              {busy === "write" ? fa.loading : fa.crawl.confirmAdd}
            </Button>
          </div>
        </div>
      ) : null}

      {preview && !preview.preview ? (
        <>
          <p className="text-up mt-3 text-sm leading-[22px]" role="status">
            {message ?? fa.crawl.enqueueDone} {fa.crawl.enqueuePendingAfter}:{" "}
            {formatNumber(preview.pending)}
          </p>
          {preview.refreshed ? (
            <p className="text-text-muted mt-1 text-xs leading-[18px]">
              {fa.crawl.enqueueRefreshed}: {formatNumber(preview.refreshed)} —{" "}
              {fa.crawl.enqueueRefreshedHint}
            </p>
          ) : null}
        </>
      ) : null}

      {error ? (
        <p className="text-danger mt-3 text-sm leading-[22px]" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
