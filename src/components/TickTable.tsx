"use client";

import { useCallback, useEffect, useState } from "react";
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

const PAGE = 200;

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

/** Cursor paging so a busy day never renders more than a few thousand rows (docs/08). */
export function TickTable({
  instrumentId,
  day,
}: {
  instrumentId: number;
  day: string;
}) {
  const [rows, setRows] = useState<Tick[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (after: string | null, append: boolean) => {
      const query = new URLSearchParams({ date: day, limit: String(PAGE) });
      if (after) query.set("cursor", after);
      const response = await fetch(
        `/api/instruments/${instrumentId}/ticks?${query.toString()}`,
      );
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as {
        rows: Tick[];
        nextCursor: string | null;
      };
      setRows((current) =>
        append ? [...(current ?? []), ...body.rows] : body.rows,
      );
      setCursor(body.nextCursor);
    },
    [day, instrumentId],
  );

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setFailed(false);
    setCursor(null);
    load(null, false).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (failed) {
    return (
      <ErrorState
        message={fa.loadError}
        action={
          <Button
            type="button"
            onClick={() => load(null, false).catch(() => setFailed(true))}
          >
            {fa.retry}
          </Button>
        }
      />
    );
  }
  if (rows === null) return <TableSkeleton rows={6} columns={4} />;
  if (rows.length === 0) return <EmptyState title={fa.emptyDay} />;

  return (
    <div className="space-y-3">
      <DataTable
        caption={fa.contract.ticksTitle}
        columns={columns}
        rows={rows}
      />
      {cursor ? (
        <Button
          type="button"
          variant="secondary"
          disabled={loadingMore}
          onClick={async () => {
            setLoadingMore(true);
            try {
              await load(cursor, true);
            } catch {
              setFailed(true);
            } finally {
              setLoadingMore(false);
            }
          }}
        >
          {loadingMore ? fa.loading : fa.contract.loadMore}
        </Button>
      ) : (
        <p className="text-text-muted text-xs leading-[18px]">
          {fa.contract.allLoaded}
        </p>
      )}
    </div>
  );
}
