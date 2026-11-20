import { Suspense } from "react";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { StatCard } from "@/components/StatCard";
import { QualityBadge } from "@/components/QualityBadge";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/States";
import { SectionSkeleton, TableSkeleton } from "@/components/Skeleton";
import { prisma } from "@/lib/db";
import { fa } from "@/lib/fa";
import {
  formatJalali,
  formatNumber,
  formatTehranTime,
  formatYear,
  jalaliMonth,
  toJalali,
} from "@/lib/time";
import { lastCrawlDay, type LastDay } from "@/lib/queries/lastDay";
import { overviewFigures } from "@/lib/queries/overview";
import { collectQuality } from "@/lib/queries/quality";

// The image build has no database, so a prerender is impossible; these queries are cheap
// by design (08 forbids COUNT(*) on Tick), so per-request rendering is the honest trade.
export const dynamic = "force-dynamic";

function percent(value: number | null): string {
  return value === null
    ? "—"
    : `${formatNumber(Math.round(value * 1000) / 10)}٪`;
}

/** Share of a whole, guarded against the empty day an uncrawled database produces. */
function share(part: number, total: number): number {
  return total === 0 ? 0 : part / total;
}

function jalaliWeekday(iso: string): string {
  const { year, month, day } = toJalali(new Date(`${iso}T12:00:00Z`));
  return fa.weekdays[(jalaliMonth(year, month).firstWeekday + day - 1) % 7];
}

/** Signed percentage against the previous traded day, with the colour of the direction. */
function change(value: number | null): { text: string; className: string } {
  if (value === null)
    return { text: "—", className: "text-text-muted tabular-nums" };
  const rounded = Math.round(value * 1000) / 10;
  return {
    text: `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${formatNumber(Math.abs(rounded))}٪`,
    className:
      rounded > 0
        ? "text-up tabular-nums"
        : rounded < 0
          ? "text-down tabular-nums"
          : "text-text-muted tabular-nums",
  };
}

function ratio(current: number, previous: number | undefined): number | null {
  if (previous === undefined || previous === 0) return null;
  return (current - previous) / previous;
}

function Bar({ covered, total }: { covered: number; total: number }) {
  const ratio = total === 0 ? 0 : covered / total;
  return (
    <div className="bg-surface-raised rounded-badge h-2 w-full overflow-hidden">
      <div
        className="bg-accent h-full"
        style={{ width: `${Math.round(ratio * 100)}%` }}
        aria-hidden="true"
      />
    </div>
  );
}

export default async function HomePage() {
  const [figures, last] = await Promise.all([
    overviewFigures(prisma),
    lastCrawlDay(prisma),
  ]);
  const empty = figures.contracts === 0;

  return (
    <PageShell title={fa.overview.title}>
      <LastDayPanel last={last} />

      <hr className="border-border mt-8 mb-6" />

      <p className="text-text max-w-[40rem]">{fa.overview.intro}</p>

      <dl className="mt-8 grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 md:grid-cols-4">
        <StatCard
          label={fa.overview.underlyings}
          value={formatNumber(figures.underlyings)}
        />
        <StatCard
          label={fa.overview.contracts}
          value={formatNumber(figures.contracts)}
          unit={fa.units.contracts}
        />
        <StatCard
          label={fa.overview.daysWithTicks}
          value={formatNumber(figures.cleanedDays)}
          unit={fa.units.days}
        />
        <StatCard
          label={fa.overview.ticks}
          value={formatNumber(figures.ticksEstimate)}
          unit={fa.units.ticks}
          hint={fa.approx}
        />
      </dl>

      <hr className="border-border mt-8 mb-6" />

      {empty ? (
        <EmptyState title={fa.noData} hint={fa.noDataHint} />
      ) : (
        // The quality summary is the heaviest query on the page; stream it so the day panel
        // and the headline figures above are usable while it computes.
        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <SectionSkeleton />
              <SectionSkeleton />
              <div className="lg:col-span-2">
                <TableSkeleton rows={5} columns={5} />
              </div>
            </div>
          }
        >
          <QualitySections />
        </Suspense>
      )}

      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm leading-[22px]">
        <Link href="/quality" className="text-accent hover:text-accent-strong">
          {fa.overview.toQuality}
        </Link>
        <Link href="/crawl" className="text-accent hover:text-accent-strong">
          {fa.overview.toCrawl}
        </Link>
      </div>
    </PageShell>
  );
}

function Line({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="text-text-muted text-sm leading-[22px]">{label}</dt>
      <dd
        className={`text-text text-sm leading-[22px] tabular-nums ${className ?? ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

/**
 * The newest crawled trading day, first: what traded, how much, who led, and how complete the day is.
 * Everything comes from `DailyBar` plus the crawl's own bookkeeping, so an unfinished day shows as
 * unfinished instead of quietly dropping rows.
 */
function LastDayPanel({ last }: { last: LastDay }) {
  if (!last.day || !last.latest) {
    return (
      <section className="border-border bg-surface rounded-panel border p-4 md:p-6">
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.overview.lastDay}
        </h2>
        <div className="mt-3">
          <EmptyState
            title={fa.overview.lastDayEmpty}
            hint={fa.overview.lastDayEmptyHint}
          />
        </div>
      </section>
    );
  }

  const { latest, previous, totals, crawl } = last;
  const tradesDelta = change(ratio(latest.trades, previous?.trades));
  const volumeDelta = change(ratio(latest.volume, previous?.volume));

  return (
    <section
      aria-label={fa.overview.lastDay}
      className="border-border bg-surface rounded-panel border p-4 md:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="text-text-muted text-sm leading-[22px]">
            {fa.overview.lastDay}
          </h2>
          <p className="text-text mt-1 text-[28px] leading-9 font-medium tabular-nums">
            {formatJalali(new Date(`${last.day}T12:00:00Z`))}{" "}
            <span className="text-text-muted text-base leading-6 font-normal">
              {jalaliWeekday(last.day)}
            </span>
          </p>
        </div>
        <p className="text-text-muted text-sm leading-[22px]">
          {crawl.lastFetchAt
            ? `${fa.overview.lastTickFile}: ${formatTehranTime(new Date(crawl.lastFetchAt))}`
            : "—"}
        </p>
      </div>
      <p className="text-text-muted mt-2 max-w-[46rem] text-sm leading-[22px]">
        {fa.overview.lastDayIntro}
      </p>

      <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 md:grid-cols-4">
        <StatCard
          label={fa.overview.contractsTraded}
          value={formatNumber(latest.contracts)}
          unit={fa.units.contracts}
          hint={`${formatNumber(totals.underlyings)} ${fa.units.underlyings}`}
        />
        <StatCard
          label={fa.overview.trades}
          value={formatNumber(latest.trades)}
          unit={fa.units.trades}
          hint={
            previous
              ? `${fa.overview.vsPreviousDay} ${tradesDelta.text}`
              : fa.overview.noPreviousDay
          }
        />
        <StatCard
          label={fa.overview.volume}
          value={formatNumber(latest.volume)}
          hint={
            previous
              ? `${fa.overview.vsPreviousDay} ${volumeDelta.text}`
              : fa.overview.noPreviousDay
          }
        />
        <StatCard
          label={fa.overview.ticksStored}
          value={formatNumber(crawl.ticksParsed)}
          unit={fa.units.ticks}
          hint={
            crawl.ticksRejected > 0
              ? `${formatNumber(crawl.ticksRejected)} ${fa.overview.rejectedColumn}`
              : fa.overview.cleaned
          }
        />
      </dl>

      <div className="mt-8">
        <section>
          <h3 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.overview.topContracts}
          </h3>
          <p className="text-text-muted mt-1 text-sm leading-[22px]">
            {fa.overview.topContractsHint} {fa.contract.priceUnit}
          </p>
          <div className="mt-3">
            <DataTable
              caption={fa.overview.topContracts}
              columns={[
                {
                  key: "symbol",
                  header: fa.instruments.symbol,
                  cell: (row) => (
                    <Link
                      href={`/instruments/${row.id}`}
                      className="text-accent hover:text-accent-strong"
                    >
                      {row.symbol}
                    </Link>
                  ),
                },
                {
                  key: "underlying",
                  header: fa.instruments.underlying,
                  hideBelow: "md",
                  cell: (row) => row.underlying ?? "—",
                },
                {
                  key: "type",
                  header: fa.instruments.type,
                  cell: (row) =>
                    row.optionType === "CALL"
                      ? fa.overview.callShort
                      : row.optionType === "PUT"
                        ? fa.overview.putShort
                        : "—",
                },
                {
                  key: "strike",
                  header: fa.instruments.strike,
                  numeric: true,
                  hideBelow: "sm",
                  cell: (row) => formatNumber(row.strike ?? 0),
                },
                {
                  key: "expiry",
                  header: fa.instruments.expiry,
                  hideBelow: "lg",
                  cell: (row) =>
                    row.expiry
                      ? formatJalali(new Date(`${row.expiry}T12:00:00Z`))
                      : "—",
                },
                {
                  key: "last",
                  header: fa.overview.lastPrice,
                  numeric: true,
                  cell: (row) => formatNumber(row.priceLast ?? 0),
                },
                {
                  key: "move",
                  header: fa.overview.priceChange,
                  numeric: true,
                  hideBelow: "sm",
                  cell: (row) => {
                    const move = change(
                      row.priceLast === null || row.priceLast === undefined
                        ? null
                        : ratio(row.priceLast, row.priceFirst ?? undefined),
                    );
                    return <span className={move.className}>{move.text}</span>;
                  },
                },
                {
                  key: "trades",
                  header: fa.overview.tradesColumn,
                  numeric: true,
                  cell: (row) => formatNumber(row.trades),
                },
                {
                  key: "volume",
                  header: fa.overview.volumeColumn,
                  numeric: true,
                  hideBelow: "md",
                  cell: (row) => formatNumber(row.volume),
                },
              ]}
              rows={last.top}
            />
          </div>
        </section>

        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          <section>
            <h3 className="text-text text-[16px] leading-6 font-medium">
              {fa.overview.callPut}
            </h3>
            <ul className="mt-3 space-y-3">
              {[
                {
                  label: fa.instruments.call,
                  contracts: totals.calls,
                  trades: totals.callTrades,
                  volume: totals.callVolume,
                },
                {
                  label: fa.instruments.put,
                  contracts: totals.puts,
                  trades: totals.putTrades,
                  volume: totals.putVolume,
                },
              ].map((side) => (
                <li key={side.label}>
                  <div className="text-text-muted flex items-baseline justify-between text-sm leading-[22px]">
                    <span>{side.label}</span>
                    <span className="text-text tabular-nums">
                      {percent(share(side.trades, latest.trades))}{" "}
                      <span className="text-text-muted">
                        · {formatNumber(side.contracts)} {fa.units.contracts}
                      </span>
                    </span>
                  </div>
                  <div className="mt-1">
                    <Bar covered={side.trades} total={latest.trades} />
                  </div>
                  <p className="text-text-muted mt-1 text-xs leading-[18px] tabular-nums">
                    {formatNumber(side.trades)} {fa.units.trades} ·{" "}
                    {formatNumber(side.volume)} {fa.overview.volume}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="text-text text-[16px] leading-6 font-medium">
              {fa.overview.activeUnderlyings}
            </h3>
            <dl className="mt-1 divide-y divide-[color:var(--border)]">
              {last.byUnderlying.map((row) => (
                <Line
                  key={row.symbol}
                  label={row.symbol}
                  value={`${formatNumber(row.trades)} ${fa.units.trades} · ${formatNumber(row.contracts)}`}
                />
              ))}
              {last.byUnderlying.length === 0 ? (
                <p className="text-text-muted py-2 text-sm leading-[22px]">
                  {fa.overview.lastDayEmpty}
                </p>
              ) : null}
            </dl>
          </section>

          <section>
            <h3 className="text-text text-[16px] leading-6 font-medium">
              {fa.overview.dayCompleteness}
            </h3>
            <dl className="mt-1 divide-y divide-[color:var(--border)]">
              <Line
                label={fa.overview.tickFiles}
                value={`${formatNumber(crawl.rawFiles)} ${fa.overview.of} ${formatNumber(latest.contracts)}`}
              />
              <Line
                label={fa.overview.cleaned}
                value={formatNumber(crawl.cleaned)}
              />
              <Line
                label={fa.overview.queuedColumn}
                value={formatNumber(crawl.pendingJobs)}
                className={crawl.pendingJobs > 0 ? "text-accent" : undefined}
              />
              <Line
                label={fa.overview.mismatchColumn}
                value={formatNumber(crawl.mismatch + crawl.other)}
                className={
                  crawl.mismatch + crawl.other > 0 ? "text-warn" : "text-up"
                }
              />
              <Line
                label={fa.overview.expiringToday}
                value={formatNumber(totals.expiring)}
              />
            </dl>
            <p className="text-text-muted mt-2 text-xs leading-[18px]">
              {fa.overview.expiringTodayHint}
            </p>
          </section>
        </div>
      </div>
    </section>
  );
}

async function QualitySections() {
  // The table below renders ten rows; asking for the default 2000 gap rows would fetch and
  // decode two hundred times more than the page shows.
  const metrics = await collectQuality(prisma, { gapLimit: 10 });
  const checks = [
    {
      label: fa.overview.coverage,
      value: percent(metrics.dayCoverageRatio),
      passed: metrics.checks.dayCoverageAtLeast98,
    },
    {
      label: fa.quality.excellent,
      value: percent(metrics.excellentRatio),
      passed: metrics.checks.excellentAtLeast98,
    },
    {
      label: fa.quality.contracts,
      value: `${formatNumber(metrics.tickInstruments)} ${fa.units.contracts}`,
      passed: metrics.checks.expiredContractsCovered,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      <section>
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.overview.checks}
        </h2>
        <dl className="mt-3 divide-y divide-[color:var(--border)]">
          {checks.map((check) => (
            <div
              key={check.label}
              className="flex items-baseline justify-between gap-4 py-2"
            >
              <dt className="text-text-muted text-sm leading-[22px]">
                {check.label}
              </dt>
              <dd className="text-text text-sm leading-[22px] tabular-nums">
                {check.value}{" "}
                <span className={check.passed ? "text-up" : "text-warn"}>
                  {check.passed ? "✓" : "✗"}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.overview.byYear}
        </h2>
        <p className="text-text-muted mt-1 text-sm leading-[22px]">
          {fa.overview.byYearHint}
        </p>
        <ul className="mt-3 space-y-2">
          {metrics.coverageByJalaliYear.map((year) => (
            <li key={year.jalaliYear}>
              <div className="text-text-muted flex justify-between text-sm leading-[22px]">
                <span>{formatYear(year.jalaliYear)}</span>
                <span className="tabular-nums">
                  {formatNumber(year.crawledContractDays)} {fa.units.of}{" "}
                  {formatNumber(year.tradedContractDays)}{" "}
                  {fa.units.contractDays}
                </span>
              </div>
              <Bar
                covered={year.crawledContractDays}
                total={year.tradedContractDays}
              />
            </li>
          ))}
          {metrics.coverageByJalaliYear.length === 0 ? (
            <li className="text-text-muted text-sm leading-[22px]">
              {fa.overview.byYearEmpty}
            </li>
          ) : null}
        </ul>
      </section>

      <section className="lg:col-span-2">
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.quality.gaps}
        </h2>
        <div className="mt-3">
          {metrics.gaps.length === 0 ? (
            <p className="text-text-muted text-sm leading-[22px]">
              {fa.quality.gapsEmpty}
            </p>
          ) : (
            <DataTable
              caption={fa.quality.gaps}
              columns={[
                {
                  key: "day",
                  header: fa.quality.day,
                  cell: (row) =>
                    formatJalali(new Date(`${row.date}T12:00:00Z`)),
                },
                {
                  key: "contract",
                  header: fa.quality.contract,
                  cell: (row) => row.symbol,
                },
                {
                  key: "status",
                  header: fa.quality.status,
                  cell: (row) => <QualityBadge status={row.status} />,
                },
                {
                  key: "parsed",
                  header: fa.quality.parsed,
                  numeric: true,
                  cell: (row) => formatNumber(row.ticksParsed),
                },
                {
                  key: "ratio",
                  header: fa.quality.matchRatio,
                  numeric: true,
                  hideBelow: "md",
                  cell: (row) => percent(row.matchRatio),
                },
              ]}
              rows={metrics.gaps.slice(0, 10)}
            />
          )}
        </div>
      </section>
    </div>
  );
}
