"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, ErrorState } from "@/components/States";
import { Skeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";
import { formatNumber, formatYear, jalaliMonth, toJalali } from "@/lib/time";

/** Declared locally: the query module reaches for Prisma and must not enter the browser bundle. */
type Day = {
  day: string;
  expected: number;
  raw: number;
  cleaned: number;
  pending: number;
};

type Totals = {
  tradedDays: number;
  crawledDays: number;
  rawFiles: number;
  contractDaysExpected: number;
  contractDaysMissing: number;
  pendingJobs: number;
};

type Coverage = {
  days: Day[];
  totals: Totals;
  window: { from: string | null; to: string | null; limit: number | null };
  earliestDay: string | null;
  latestDay: string | null;
};

type Month = { year: number; month: number };

type State = {
  label: string;
  mark: string;
  tone: string;
  fill: string;
};

/** Text plus a mark, never colour alone (docs/12 accessibility floor). */
function stateOf(row: Day): State {
  if (row.pending > 0) {
    return {
      label: fa.crawl.coverageQueued,
      mark: "→",
      tone: "text-accent border-accent",
      fill: "bg-accent/10",
    };
  }
  if (row.raw === 0) {
    return {
      label: fa.crawl.coverageNone,
      mark: "✕",
      tone: "text-danger border-danger",
      fill: "bg-danger/10",
    };
  }
  if (row.raw < row.expected) {
    return {
      label: fa.crawl.coveragePartial,
      mark: "≠",
      tone: "text-warn border-warn",
      fill: "bg-warn/10",
    };
  }
  if (row.cleaned < row.raw) {
    return {
      label: fa.crawl.coverageCleanPending,
      mark: "↻",
      tone: "text-warn border-warn",
      fill: "bg-warn/10",
    };
  }
  return {
    label: fa.crawl.coverageFull,
    mark: "✓",
    tone: "text-up border-up",
    fill: "bg-up/10",
  };
}

const UNKNOWN: State = {
  label: fa.crawl.coverageUnknown,
  mark: "·",
  tone: "text-text-muted border-border",
  fill: "",
};

const LEGEND: State[] = [
  stateOf({ day: "", expected: 1, raw: 1, cleaned: 1, pending: 0 }),
  stateOf({ day: "", expected: 2, raw: 1, cleaned: 1, pending: 0 }),
  stateOf({ day: "", expected: 1, raw: 1, cleaned: 1, pending: 1 }),
  stateOf({ day: "", expected: 1, raw: 1, cleaned: 0, pending: 0 }),
  stateOf({ day: "", expected: 1, raw: 0, cleaned: 0, pending: 0 }),
  UNKNOWN,
];

function Badge({ state }: { state: State }) {
  return (
    <span
      className={`rounded-badge inline-flex min-h-6 items-center gap-1 border px-2 text-xs leading-[18px] ${state.tone}`}
    >
      <span aria-hidden="true">{state.mark}</span>
      {state.label}
    </span>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-text-muted text-xs leading-[18px]">{label}</dt>
      <dd className="text-text mt-1 text-[20px] leading-[28px] font-medium tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function monthIndex(month: Month): number {
  return month.year * 12 + month.month;
}

/** «۶ آبان ۱۴۰۵», the way a Persian calendar writes a day. */
function dayLabel(isoDay: string): string {
  const { year, month, day } = toJalali(new Date(`${isoDay}T00:00:00Z`));
  return `${formatNumber(day)} ${fa.months[month - 1]} ${formatYear(year)}`;
}

function monthOf(isoDay: string): Month {
  const { year, month } = toJalali(new Date(`${isoDay}T00:00:00Z`));
  return { year, month };
}

function shiftMonth(month: Month, delta: number): Month {
  const next = month.month + delta;
  return {
    year: month.year + Math.floor((next - 1) / 12),
    month: ((next - 1 + 12) % 12) + 1,
  };
}

export function CoveragePanel() {
  const [month, setMonth] = useState<Month | null>(null);
  const [loaded, setLoaded] = useState<{
    month: Month;
    data: Coverage;
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const firstLoad = useRef(true);
  const request = useRef(0);

  const load = useCallback(async (target: Month) => {
    const id = ++request.current;
    setBusy(true);
    try {
      const range = jalaliMonth(target.year, target.month);
      const query = new URLSearchParams({
        from: range.dates[0],
        to: range.dates[range.dates.length - 1],
      });
      const response = await fetch(`/api/crawl/coverage?${query.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as Coverage;
      if (id !== request.current) return;
      setLoaded({ month: target, data: body });
      setFailed(false);
      if (firstLoad.current) {
        firstLoad.current = false;
        // Nobody crawls every day: open on the newest month that has data, not on today's.
        if (body.days.length === 0 && body.latestDay) {
          const latest = monthOf(body.latestDay);
          if (monthIndex(latest) !== monthIndex(target)) setMonth(latest);
        }
      }
    } catch {
      if (id !== request.current) return;
      setFailed(true);
    } finally {
      if (id === request.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const today = toJalali(new Date());
    setMonth({ year: today.year, month: today.month });
  }, []);

  useEffect(() => {
    if (month) load(month);
  }, [load, month]);

  /** Only the response for the month on screen may drive the grid; a switch shows a skeleton. */
  const fresh =
    month && loaded && monthIndex(loaded.month) === monthIndex(month)
      ? loaded.data
      : null;

  useEffect(() => {
    if (!fresh) return;
    setSelected((current) =>
      current && fresh.days.some((row) => row.day === current)
        ? current
        : (fresh.days[0]?.day ?? null),
    );
  }, [fresh]);

  const calendar = useMemo(
    () => (month ? jalaliMonth(month.year, month.month) : null),
    [month],
  );
  const byDay = useMemo(
    () => new Map((fresh?.days ?? []).map((row) => [row.day, row])),
    [fresh],
  );
  const weeks = useMemo(() => {
    if (!calendar) return [];
    const cells: ({ date: string; day: number } | null)[] = Array.from(
      { length: calendar.firstWeekday },
      () => null,
    );
    calendar.dates.forEach((date, index) =>
      cells.push({ date, day: index + 1 }),
    );
    while (cells.length % 7 !== 0) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, week) =>
      cells.slice(week * 7, week * 7 + 7),
    );
  }, [calendar]);

  if (!month) return <Skeleton className="h-40 w-full" />;

  const known = loaded?.data ?? null;
  const earliest = known?.earliestDay ? monthOf(known.earliestDay) : null;
  const latest = known?.latestDay ? monthOf(known.latestDay) : null;
  const atEarliest = earliest && monthIndex(month) <= monthIndex(earliest);
  const atLatest = latest && monthIndex(month) >= monthIndex(latest);
  const selectedRow = fresh
    ? ((selected ? byDay.get(selected) : undefined) ?? fresh.days[0] ?? null)
    : null;
  const selectedState = selectedRow ? stateOf(selectedRow) : null;

  return (
    <section className="border-border bg-surface rounded-panel border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.crawl.coverageTitle}
        </h2>
        <Button type="button" onClick={() => load(month)} disabled={busy}>
          {busy ? fa.loading : fa.crawl.coverageRefresh}
        </Button>
      </div>
      <p className="text-text-muted mt-2 max-w-[46rem] text-sm leading-[22px]">
        {fa.crawl.coverageIntro}
      </p>
      {failed && fresh ? (
        <p role="alert" className="text-danger mt-2 text-sm leading-[22px]">
          {fa.crawl.coverageLoadError}
        </p>
      ) : null}

      {known ? (
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          <Total
            label={fa.crawl.coverageTradedDays}
            value={formatNumber(known.totals.tradedDays)}
          />
          <Total
            label={fa.crawl.coverageDaysWithRaw}
            value={formatNumber(known.totals.crawledDays)}
          />
          <Total
            label={fa.crawl.coverageMissing}
            value={formatNumber(known.totals.contractDaysMissing)}
          />
          <Total
            label={fa.crawl.coveragePendingAll}
            value={formatNumber(known.totals.pendingJobs)}
          />
        </dl>
      ) : null}

      {!known ? (
        <Skeleton className="mt-4 h-96 w-full" />
      ) : known.latestDay === null ? (
        <p className="text-text-muted mt-4 text-sm leading-[22px]">
          {fa.crawl.coverageEmpty}
        </p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                onClick={() => setMonth(shiftMonth(month, -1))}
                disabled={Boolean(atEarliest) || busy}
              >
                {fa.crawl.coverageMonthPrev}
              </Button>
              <p className="text-text text-sm leading-[22px] font-medium">
                {fa.months[month.month - 1]} {formatYear(month.year)}
              </p>
              <Button
                type="button"
                onClick={() => setMonth(shiftMonth(month, 1))}
                disabled={Boolean(atLatest) || busy}
              >
                {fa.crawl.coverageMonthNext}
              </Button>
            </div>

            {fresh ? (
              <table
                className="mt-3 w-full table-fixed border-separate border-spacing-1"
                aria-label={fa.crawl.coverageCalendar}
              >
                <thead>
                  <tr>
                    {fa.weekdays.map((weekday) => (
                      <th
                        key={weekday}
                        scope="col"
                        aria-label={weekday}
                        className="text-text-muted text-xs leading-[18px] font-normal"
                      >
                        {weekday.slice(0, 1)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((week, index) => (
                    <tr key={index}>
                      {week.map((cell, column) => {
                        if (!cell) {
                          return <td key={`empty-${column}`} />;
                        }
                        const row = byDay.get(cell.date);
                        const state = row ? stateOf(row) : UNKNOWN;
                        const label = `${dayLabel(cell.date)}، ${state.label}`;
                        const isSelected = cell.date === selectedRow?.day;
                        return (
                          <td key={cell.date} className="p-0">
                            <button
                              type="button"
                              disabled={!row}
                              onClick={() => setSelected(cell.date)}
                              aria-pressed={isSelected}
                              aria-label={
                                row
                                  ? `${label}، ${fa.crawl.coverageExpected} ${formatNumber(row.expected)}، ${fa.crawl.coverageRaw} ${formatNumber(row.raw)}`
                                  : label
                              }
                              className={`rounded-control flex min-h-11 w-full flex-col items-center justify-center border px-1 text-xs leading-[18px] ${
                                row
                                  ? state.tone
                                  : "border-border text-text-muted"
                              } ${row ? state.fill : ""} ${
                                isSelected
                                  ? "outline-accent outline-2 outline-offset-1"
                                  : ""
                              }`}
                            >
                              <span className="tabular-nums">
                                {formatNumber(cell.day)}
                              </span>
                              <span aria-hidden="true" className="text-[10px]">
                                {row ? state.mark : "·"}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : failed ? (
              <div className="mt-3">
                <ErrorState
                  message={fa.crawl.coverageLoadError}
                  action={
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => load(month)}
                    >
                      {fa.retry}
                    </Button>
                  }
                />
              </div>
            ) : (
              <Skeleton className="mt-3 h-80 w-full" />
            )}
          </div>

          <div className="space-y-4">
            {fresh ? (
              selectedRow && selectedState ? (
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-text text-sm leading-[22px] font-medium">
                      {dayLabel(selectedRow.day)}
                    </h3>
                    <Badge state={selectedState} />
                  </div>
                  <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-[18px]">
                    <div className="flex gap-1">
                      <dt className="text-text-muted">
                        {fa.crawl.coverageExpected}:
                      </dt>
                      <dd className="text-text tabular-nums">
                        {formatNumber(selectedRow.expected)}
                      </dd>
                    </div>
                    <div className="flex gap-1">
                      <dt className="text-text-muted">
                        {fa.crawl.coverageRaw}:
                      </dt>
                      <dd className="text-text tabular-nums">
                        {formatNumber(selectedRow.raw)}
                      </dd>
                    </div>
                    <div className="flex gap-1">
                      <dt className="text-text-muted">
                        {fa.crawl.coverageCleaned}:
                      </dt>
                      <dd className="text-text tabular-nums">
                        {formatNumber(selectedRow.cleaned)}
                      </dd>
                    </div>
                    <div className="flex gap-1">
                      <dt className="text-text-muted">
                        {fa.crawl.coveragePending}:
                      </dt>
                      <dd className="text-text tabular-nums">
                        {formatNumber(selectedRow.pending)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <p className="text-text-muted text-sm leading-[22px]">
                  {fa.crawl.coverageMonthEmpty}
                </p>
              )
            ) : null}

            <div>
              <h3 className="text-text-muted text-xs leading-[18px] font-medium">
                {fa.crawl.coverageLegend}
              </h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {LEGEND.map((state) => (
                  <li key={state.label}>
                    <Badge state={state} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <p className="text-text-muted mt-4 text-xs leading-[18px]">
        {fa.crawl.coverageUnknownHint}
      </p>
      <p className="text-text-muted mt-1 text-xs leading-[18px]">
        {fa.crawl.coverageNote}
      </p>
    </section>
  );
}
