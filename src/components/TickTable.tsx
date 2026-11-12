"use client";

import { useEffect, useRef, useState } from "react";
import { DataTable, type Column } from "@/components/DataTable";
import { TableSkeleton } from "@/components/Skeleton";
import { Button, EmptyState, ErrorState } from "@/components/States";
import { fa } from "@/lib/fa";
import { formatNumber, formatTehranTime } from "@/lib/time";

type Tick = {
  ts: string;
  seq: number;
  price: number;
  volume: number;
  tranNo: number | null;
};

type Page = { rows: Tick[]; nextCursor: string | null };

const PAGE = 50;

const columns: Column<Tick>[] = [
  {
    key: "time",
    header: fa.contract.time,
    cell: (row) => formatTehranTime(new Date(row.ts)),
  },
  {
    key: "price",
    header: fa.contract.price,
    numeric: true,
    cell: (row) => formatNumber(row.price),
  },
  {
    key: "volume",
    header: fa.contract.volume,
    numeric: true,
    cell: (row) => formatNumber(row.volume),
  },
  {
    key: "seq",
    header: fa.contract.seq,
    numeric: true,
    hideBelow: "md",
    cell: (row) => formatNumber(row.seq),
  },
];

/**
 * Ticks of one day, newest first, 50 to a page with صفحه قبل / صفحه بعد. The endpoint is cursor-only
 * (docs/07) — a page is asked for with the cursor the page before it returned — so `cursors[i]`
 * remembers how to reach page `i`, and «قبلی» goes back to a real page instead of scrolling through
 * everything appended so far. Reading backwards is `order=desc`: page 1 is the close of the session,
 * so the trades a reader cares about come first and «بعد» walks into the morning. Only the current
 * page is in the DOM (docs/08). The page number is a position, not a slice of a known total: counting
 * `Tick` to print «از ۵» is exactly what the rule forbids, so the last page says so when it arrives.
 */
export function TickTable({
  instrumentId,
  day,
}: {
  instrumentId: number;
  day: string;
}) {
  const [page, setPage] = useState(0);
  const [current, setCurrent] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const cursors = useRef<(string | null)[]>([null]);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({
      date: day,
      limit: String(PAGE),
      order: "desc",
    });
    const cursor = cursors.current[page];
    if (cursor) query.set("cursor", cursor);
    setCurrent(null);
    setFailed(false);
    fetch(`/api/instruments/${instrumentId}/ticks?${query.toString()}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        return (await response.json()) as Page;
      })
      .then((body) => {
        if (cancelled) return;
        cursors.current[page + 1] = body.nextCursor;
        setCurrent(body);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [day, instrumentId, page, retry]);

  // Every page is the same height, so without this the viewport stays parked at the bottom of the
  // table it just replaced. Only past the first page: on load the reader has not scrolled yet.
  useEffect(() => {
    if (page > 0 && current) top.current?.scrollIntoView({ block: "start" });
  }, [current, page]);

  if (failed) {
    return (
      <ErrorState
        message={fa.loadError}
        action={
          <Button type="button" onClick={() => setRetry((n) => n + 1)}>
            {fa.retry}
          </Button>
        }
      />
    );
  }
  if (current === null) return <TableSkeleton rows={6} columns={4} />;
  if (current.rows.length === 0) return <EmptyState title={fa.emptyDay} />;

  return (
    <div ref={top} className="space-y-3">
      <DataTable
        caption={fa.contract.ticksTitle}
        columns={columns}
        rows={current.rows}
      />
      <nav
        aria-label={fa.contract.tickPager}
        className="text-text-muted flex flex-wrap items-center gap-x-4 gap-y-2 text-sm leading-[22px]"
      >
        <Button
          type="button"
          variant="secondary"
          disabled={page === 0}
          onClick={() => setPage((n) => n - 1)}
        >
          {fa.instruments.previous}
        </Button>
        <span className="tabular-nums" role="status">
          {fa.instruments.page} {formatNumber(page + 1)}
          <span className="mx-2">·</span>
          {formatNumber(current.rows.length)} {fa.contract.ticksOnPage}
          <span className="mx-2">·</span>
          {fa.contract.ticksNewestFirst}
        </span>
        <Button
          type="button"
          variant="secondary"
          disabled={!current.nextCursor}
          onClick={() => setPage((n) => n + 1)}
        >
          {fa.instruments.next}
        </Button>
      </nav>
      {current.nextCursor || page === 0 ? null : (
        <p className="text-text-muted text-xs leading-[18px]">
          {fa.contract.lastPage}
        </p>
      )}
    </div>
  );
}
