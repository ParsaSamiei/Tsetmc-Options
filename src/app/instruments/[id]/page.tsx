import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { DataTable } from "@/components/DataTable";
import { QualityBadge } from "@/components/QualityBadge";
import { EmptyState } from "@/components/States";
import { ChartSkeleton, TableSkeleton } from "@/components/Skeleton";
import { ChartSection } from "@/components/ChartSection";
import { DaySelector, type DayOption } from "@/components/DaySelector";
import { TickTable } from "@/components/TickTable";
import { LastPriceWidget } from "@/components/LastPriceWidget";
import { prisma } from "@/lib/db";
import { fa } from "@/lib/fa";
import { noteFa } from "@/lib/qualityNoteFa";
import { formatJalali, formatNumber } from "@/lib/time";
import {
  dailyBars,
  daysWithTicks,
  instrumentDetail,
  qualityForInstrument,
} from "@/lib/queries/instruments";

// The image build has no database, so a prerender is impossible; these queries are cheap
// by design (08 forbids COUNT(*) on Tick), so per-request rendering is the honest trade.
export const dynamic = "force-dynamic";

type Search = Promise<{ day?: string }>;

function dayLabel(date: string): string {
  return formatJalali(new Date(`${date}T12:00:00Z`));
}

async function Days({ id }: { id: number }): Promise<DayOption[]> {
  const rows = await daysWithTicks(prisma, id);
  return rows.map((row) => ({
    date: row.date,
    label: dayLabel(row.date),
    ticks: row.ticks,
  }));
}

async function Header({ id }: { id: number }) {
  const instrument = await instrumentDetail(prisma, id);
  if (!instrument) notFound();
  return (
    <header className="space-y-2">
      <h1 className="text-text text-[24px] leading-8 font-medium">
        {instrument.symbol}
      </h1>
      <p className="text-text-muted text-sm leading-[22px]">
        <Link
          href={`/instruments?underlying=${instrument.underlyingSymbol ?? ""}`}
          className="text-accent hover:text-accent-strong"
        >
          {instrument.underlyingSymbol ?? instrument.underlyingInsCode}
        </Link>
        <span className="text-text ms-4">
          {instrument.optionType === "CALL"
            ? fa.instruments.call
            : fa.instruments.put}
        </span>
        <span className="ms-4 tabular-nums">
          {fa.contract.strike}: {formatNumber(instrument.strike ?? 0)}{" "}
          {fa.units.rials}
        </span>
      </p>
      <dl className="text-text-muted flex flex-wrap gap-x-6 gap-y-1 text-xs leading-[18px]">
        <div className="flex gap-1">
          <dt>{fa.contract.expiry}:</dt>
          <dd className="text-text tabular-nums">
            {instrument.expiry
              ? dayLabel(instrument.expiry.toISOString().slice(0, 10))
              : fa.contract.unknown}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>{fa.contract.lastTradeDay}:</dt>
          <dd className="text-text tabular-nums">
            {instrument.lastTradeDay
              ? dayLabel(instrument.lastTradeDay.toISOString().slice(0, 10))
              : fa.contract.unknown}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>{fa.contract.insCode}:</dt>
          <dd className="text-text tabular-nums">{instrument.insCode}</dd>
        </div>
      </dl>
    </header>
  );
}

async function Daily({ id }: { id: number }) {
  const rows = (await dailyBars(prisma, { instrumentId: id }))
    .slice(-30)
    .reverse();
  if (rows.length === 0) {
    return <EmptyState title={fa.contract.dailyEmpty} />;
  }
  return (
    <DataTable
      caption={fa.contract.dailyTitle}
      columns={[
        {
          key: "date",
          header: fa.quality.day,
          cell: (row) => formatJalali(row.date),
        },
        {
          key: "close",
          header: fa.contract.close,
          numeric: true,
          cell: (row) => formatNumber(row.priceClose ?? 0),
        },
        {
          key: "high",
          header: fa.contract.high,
          numeric: true,
          hideBelow: "sm",
          cell: (row) => formatNumber(row.priceHigh ?? 0),
        },
        {
          key: "low",
          header: fa.contract.low,
          numeric: true,
          hideBelow: "sm",
          cell: (row) => formatNumber(row.priceLow ?? 0),
        },
        {
          key: "volume",
          header: fa.contract.volume,
          numeric: true,
          hideBelow: "md",
          cell: (row) => formatNumber(Number(row.volume ?? 0)),
        },
        {
          key: "trades",
          header: fa.units.trades,
          numeric: true,
          hideBelow: "md",
          cell: (row) => formatNumber(row.tradeCount ?? 0),
        },
      ]}
      rows={rows}
    />
  );
}

async function DayQuality({ id, day }: { id: number; day: string }) {
  const rows = await qualityForInstrument(prisma, {
    instrumentId: id,
    from: day,
    to: day,
  });
  const row = rows[0];
  if (!row) {
    return (
      <p className="text-text-muted text-sm leading-[22px]">{fa.notCrawled}</p>
    );
  }
  const reasons = Object.entries(row.rejected).filter(([, count]) => count > 0);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <QualityBadge status={row.status} />
        <span className="text-text-muted text-xs leading-[18px]">
          {fa.quality.parsed}{" "}
          <span className="text-text tabular-nums">
            {formatNumber(row.ticksParsed)}
          </span>
        </span>
        {row.dailyTradeCount !== null ? (
          <span className="text-text-muted text-xs leading-[18px]">
            {fa.quality.dailyCount}{" "}
            <span className="text-text tabular-nums">
              {formatNumber(row.dailyTradeCount)}
            </span>
          </span>
        ) : null}
      </div>
      {reasons.length > 0 ? (
        <ul className="text-text-muted space-y-1 text-xs leading-[18px]">
          {reasons.map(([reason, count]) => (
            <li key={reason}>
              {(fa.quality.reasons as Record<string, string>)[reason] ?? reason}
              : {formatNumber(count)}
            </li>
          ))}
        </ul>
      ) : null}
      {row.notes.map((note) => (
        <p key={note} className="text-text-muted text-xs leading-[18px]">
          {
            // `noteFa` knows the cleaner's sentences; anything else is a raw parser message and
            // `bdi` keeps its own direction, so an English lead-in cannot reorder on this RTL page.
            <bdi>{noteFa(note)}</bdi>
          }
        </p>
      ))}
    </div>
  );
}

export default async function InstrumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Search;
}) {
  const { id: rawId } = await params;
  const query = await searchParams;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const days = await Days({ id });
  const day =
    query.day && days.some((entry) => entry.date === query.day)
      ? query.day
      : (days.at(-1)?.date ?? "");

  return (
    <PageShell title={fa.nav.instruments}>
      <Suspense fallback={<TableSkeleton rows={2} columns={2} />}>
        <Header id={id} />
      </Suspense>

      <hr className="border-border mt-6 mb-6" />

      {days.length === 0 ? (
        <EmptyState title={fa.contract.noDays} hint={fa.contract.noDaysHint} />
      ) : (
        <div className="space-y-8">
          <Suspense fallback={<TableSkeleton rows={1} columns={1} />}>
            <DaySelector days={days} />
          </Suspense>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <h2 className="text-text mb-3 text-[20px] leading-[28px] font-medium">
                {fa.contract.chart}
              </h2>
              <Suspense fallback={<ChartSkeleton />}>
                <ChartSection instrumentId={id} day={day} />
              </Suspense>
            </div>

            <div className="space-y-6">
              <h2 className="text-text text-[20px] leading-[28px] font-medium">
                {fa.contract.qualityTitle}
              </h2>
              <Suspense fallback={<TableSkeleton rows={2} columns={2} />}>
                <DayQuality id={id} day={day} />
              </Suspense>
              <LastPriceWidget instrumentId={id} day={day} />
            </div>
          </div>

          <section>
            <h2 className="text-text mb-3 text-[20px] leading-[28px] font-medium">
              {fa.contract.ticksTitle}
              <span className="text-text-muted ms-3 text-sm leading-[22px]">
                {dayLabel(day)}
              </span>
            </h2>
            <Suspense fallback={<TableSkeleton rows={8} columns={4} />}>
              {/* `key` remounts the pager with the day, so page 3 of one day is never page 3 of the next. */}
              <TickTable key={day} instrumentId={id} day={day} />
            </Suspense>
          </section>

          <section>
            <h2 className="text-text mb-3 text-[20px] leading-[28px] font-medium">
              {fa.contract.dailyTitle}
            </h2>
            <Suspense fallback={<TableSkeleton rows={6} columns={6} />}>
              <Daily id={id} />
            </Suspense>
          </section>
        </div>
      )}
    </PageShell>
  );
}
