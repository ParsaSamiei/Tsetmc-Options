import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { DataTable } from "@/components/DataTable";
import { QualityBadge } from "@/components/QualityBadge";
import { EmptyState } from "@/components/States";
import { prisma } from "@/lib/db";
import { fa } from "@/lib/fa";
import { formatJalali, formatNumber, formatYear } from "@/lib/time";
import { collectQuality } from "@/lib/queries/quality";
import { qualityGaps, type GapListRow } from "@/lib/queries/instruments";

// The image build has no database, so a prerender is impossible; these queries are cheap
// by design (08 forbids COUNT(*) on Tick), so per-request rendering is the honest trade.
export const dynamic = "force-dynamic";

type Search = Promise<{ page?: string; status?: string }>;

const STATUSES = [
  "OK",
  "MISMATCH",
  "MISSING_RAW",
  "NO_DAILY",
  "PARSE_ERROR",
] as const;

/** The bar takes the status tone, so a wall of missing raw files never reads as success. */
const BAR_TONE: Record<string, string> = {
  OK: "bg-up",
  MISMATCH: "bg-warn",
  MISSING_RAW: "bg-danger",
  NO_DAILY: "bg-chart-2",
  PARSE_ERROR: "bg-danger",
};

function percent(value: number | null): string {
  return value === null
    ? "—"
    : `${formatNumber(Math.round(value * 1000) / 10)}٪`;
}

/** Why a row is not `OK`, in the reader's terms rather than the status enum's. */
function gapReason(row: GapListRow): string {
  if (row.status === "MISMATCH") {
    return row.ticksParsed === 0 && (row.dailyTradeCount ?? 0) > 0
      ? fa.quality.gapReasons.emptyFile
      : fa.quality.gapReasons.countDrift;
  }
  if (row.status === "MISSING_RAW") return fa.quality.gapReasons.noRaw;
  if (row.status === "NO_DAILY") return fa.quality.gapReasons.noDaily;
  if (row.status === "PARSE_ERROR") return fa.quality.gapReasons.parseError;
  return "—";
}

function Row({
  label,
  value,
  passed,
}: {
  label: string;
  value: string;
  passed?: boolean;
}) {
  return (
    <div className="border-border flex items-baseline justify-between gap-4 border-b py-2 last:border-b-0">
      <dt className="text-text-muted text-sm leading-[22px]">{label}</dt>
      <dd className="text-text text-sm leading-[22px] tabular-nums">
        {value}
        {passed === undefined ? null : (
          <span className={passed ? "text-up ms-2" : "text-warn ms-2"}>
            {passed ? "✓" : "✗"}
          </span>
        )}
      </dd>
    </div>
  );
}

export default async function QualityPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  const query = await searchParams;
  const page = Math.max(1, Number(query.page ?? "1") || 1);
  const status = STATUSES.includes(query.status as (typeof STATUSES)[number])
    ? query.status
    : undefined;

  const metrics = await collectQuality(prisma);
  const gaps = await qualityGaps(prisma, {
    status,
    page,
    pageSize: 25,
  });
  const pages = Math.max(1, Math.ceil(gaps.total / 25));

  const link = (next: number) =>
    `/quality?page=${next}${status ? `&status=${status}` : ""}`;

  return (
    <PageShell title={fa.quality.title}>
      {metrics.reportRows === 0 ? (
        <EmptyState title={fa.noData} hint={fa.quality.reportEmpty} />
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section>
            <h2 className="text-text text-[20px] leading-[28px] font-medium">
              {fa.quality.checks}
            </h2>
            <dl className="mt-3">
              <Row
                label={fa.overview.coverage}
                value={percent(metrics.dayCoverageRatio)}
                passed={metrics.checks.dayCoverageAtLeast98}
              />
              <Row
                label={fa.quality.excellent}
                value={percent(metrics.excellentRatio)}
                passed={metrics.checks.excellentAtLeast98}
              />
              <Row
                label={fa.overview.underlyings}
                value={`${formatNumber(metrics.underlyingsRepresented)} ${fa.units.of} ${formatNumber(metrics.underlyingTotal)}`}
                passed={metrics.checks.allUnderlyingsRepresented}
              />
              <Row
                label={fa.contract.expiry}
                value={
                  metrics.checks.expiredContractsCovered
                    ? fa.quality.reached
                    : fa.quality.notReached
                }
                passed={metrics.checks.expiredContractsCovered}
              />
            </dl>

            <h2 className="text-text mt-8 text-[20px] leading-[28px] font-medium">
              {fa.quality.ratios}
            </h2>
            <dl className="mt-3">
              <Row
                label={fa.quality.matchRatio}
                value={percent(
                  metrics.rejectedRate === null
                    ? null
                    : 1 - metrics.rejectedRate,
                )}
              />
              <Row
                label={fa.quality.rejected}
                value={`${percent(metrics.rejectedRate)} (${formatNumber(metrics.ticksTotal)} ${fa.units.ticks})`}
              />
              <Row
                label={fa.quality.rows}
                value={formatNumber(metrics.reportRows)}
              />
              <Row
                label={fa.quality.days}
                value={formatNumber(metrics.daysWithTicks)}
              />
              <Row
                label={fa.quality.contracts}
                value={formatNumber(metrics.tickInstruments)}
              />
            </dl>
          </section>

          <section>
            <h2 className="text-text text-[20px] leading-[28px] font-medium">
              {fa.quality.statusBreakdown}
            </h2>
            <ul className="mt-3 space-y-2">
              {STATUSES.map((entry) => {
                const count = metrics.statusDays[entry] ?? 0;
                const ratio =
                  metrics.reportRows === 0 ? 0 : count / metrics.reportRows;
                return (
                  <li key={entry}>
                    <div className="text-text-muted flex items-center justify-between gap-3 text-sm leading-[22px]">
                      <QualityBadge status={entry} />
                      <span className="tabular-nums">
                        {formatNumber(count)} {fa.units.days}
                      </span>
                    </div>
                    <div className="bg-surface-raised rounded-badge mt-1 h-2 w-full overflow-hidden">
                      <div
                        className={`h-full ${BAR_TONE[entry] ?? "bg-accent"}`}
                        style={{ width: `${Math.round(ratio * 100)}%` }}
                        aria-hidden="true"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>

            <h2 className="text-text mt-8 text-[20px] leading-[28px] font-medium">
              {fa.quality.rejectedByReason}
            </h2>
            <dl className="mt-3">
              {Object.entries(metrics.rejectedByReason).map(
                ([reason, count]) => (
                  <Row
                    key={reason}
                    label={
                      (fa.quality.reasons as Record<string, string>)[reason] ??
                      reason
                    }
                    value={formatNumber(count)}
                  />
                ),
              )}
            </dl>

            <h2 className="text-text mt-8 text-[20px] leading-[28px] font-medium">
              {fa.overview.byYear}
            </h2>
            <p className="text-text-muted mt-1 text-sm leading-[22px]">
              {fa.overview.byYearHint}
            </p>
            <dl className="mt-3">
              {metrics.coverageByJalaliYear.map((year) => (
                <Row
                  key={year.jalaliYear}
                  label={formatYear(year.jalaliYear)}
                  value={`${formatNumber(year.crawledContractDays)} ${fa.units.of} ${formatNumber(year.tradedContractDays)} ${fa.units.contractDays}`}
                />
              ))}
            </dl>
            {metrics.coverageByJalaliYear.length === 0 ? (
              <p className="text-text-muted mt-2 text-sm leading-[22px]">
                {fa.overview.byYearEmpty}
              </p>
            ) : null}
          </section>

          <section className="lg:col-span-2">
            <h2 className="text-text text-[20px] leading-[28px] font-medium">
              {fa.quality.gaps}
            </h2>
            <p className="text-text-muted mt-1 text-sm leading-[22px]">
              {fa.quality.gapsHint}
            </p>
            <div className="mt-3">
              {gaps.rows.length === 0 ? (
                <EmptyState title={fa.quality.gapsEmpty} />
              ) : (
                <DataTable
                  caption={fa.quality.gaps}
                  columns={[
                    {
                      key: "contract",
                      header: fa.quality.contract,
                      cell: (row) => (
                        <Link
                          href={`/instruments/${row.instrumentId}`}
                          className="text-accent hover:text-accent-strong"
                        >
                          {row.symbol}
                        </Link>
                      ),
                    },
                    {
                      key: "day",
                      header: fa.quality.day,
                      cell: (row) =>
                        formatJalali(new Date(`${row.date}T12:00:00Z`)),
                    },
                    {
                      key: "status",
                      header: fa.quality.status,
                      cell: (row) => <QualityBadge status={row.status} />,
                    },
                    {
                      key: "reason",
                      header: fa.quality.reason,
                      hideBelow: "lg",
                      cell: (row) => gapReason(row),
                    },
                    {
                      key: "parsed",
                      header: fa.quality.parsed,
                      numeric: true,
                      cell: (row) => formatNumber(row.ticksParsed),
                    },
                    {
                      key: "daily",
                      header: fa.quality.dailyCount,
                      numeric: true,
                      hideBelow: "md",
                      cell: (row) => formatNumber(row.dailyTradeCount ?? 0),
                    },
                    {
                      key: "ratio",
                      header: fa.quality.matchRatio,
                      numeric: true,
                      hideBelow: "sm",
                      cell: (row) => percent(row.matchRatio),
                    },
                  ]}
                  rows={gaps.rows}
                />
              )}
            </div>

            <nav className="text-text-muted mt-4 flex items-center gap-4 text-sm leading-[22px]">
              {page > 1 ? (
                <Link
                  href={link(page - 1)}
                  className="rounded-control border-border hover:bg-surface-raised text-text inline-flex min-h-11 items-center border px-3 md:min-h-9"
                >
                  {fa.instruments.previous}
                </Link>
              ) : null}
              <span className="tabular-nums">
                {fa.instruments.page} {formatNumber(page)} /{" "}
                {formatNumber(pages)}
              </span>
              {page < pages ? (
                <Link
                  href={link(page + 1)}
                  className="rounded-control border-border hover:bg-surface-raised text-text inline-flex min-h-11 items-center border px-3 md:min-h-9"
                >
                  {fa.instruments.next}
                </Link>
              ) : null}
            </nav>
          </section>
        </div>
      )}
    </PageShell>
  );
}
