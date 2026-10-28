import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { StatCard } from "@/components/StatCard";
import { QualityBadge } from "@/components/QualityBadge";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/States";
import { prisma } from "@/lib/db";
import { fa } from "@/lib/fa";
import { formatJalali, formatNumber, formatYear } from "@/lib/time";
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
  const figures = await overviewFigures(prisma);
  const empty = figures.contracts === 0;

  return (
    <PageShell title={fa.overview.title}>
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
        <QualitySections />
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

async function QualitySections() {
  const metrics = await collectQuality(prisma);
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
