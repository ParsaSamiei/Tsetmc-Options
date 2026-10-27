import type { ReactNode } from "react";
import { fa } from "@/lib/fa";

type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer rounded-badge bg-surface-raised ${className}`}
    />
  );
}

export function LoadingRegion({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Shapes match the final layout so nothing shifts when data arrives (docs/08). */
export function FiguresSkeleton({ count = 4 }: { count?: number }) {
  return (
    <LoadingRegion label={fa.loading}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
        {Array.from({ length: count }, (_, index) => (
          <div key={index}>
            <Skeleton className="h-5 w-24" />
            <Skeleton className="mt-2 h-10 w-32" />
          </div>
        ))}
      </dl>
    </LoadingRegion>
  );
}

export function TableSkeleton({
  rows = 6,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <LoadingRegion label={fa.loading}>
      <div className="border-border bg-surface rounded-panel border p-3">
        <div className="mb-3 flex gap-3">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={index} className="h-5 w-20" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, rowIndex) => (
          <div
            key={rowIndex}
            className="border-border flex gap-3 border-b py-2 last:border-b-0"
          >
            {Array.from({ length: columns }, (_, index) => (
              <Skeleton key={index} className="h-5 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}

export function ChartSkeleton({ timeframes = 4 }: { timeframes?: number }) {
  return (
    <LoadingRegion label={fa.loading}>
      <div className="mb-3 flex gap-2">
        {Array.from({ length: timeframes }, (_, index) => (
          <Skeleton key={index} className="h-9 w-12" />
        ))}
      </div>
      <Skeleton className="h-[280px] w-full md:h-[420px]" />
    </LoadingRegion>
  );
}

/** The filter panels on /instruments and /chain are bordered grids of labelled inputs. */
export function FilterSkeleton({ fields = 5 }: { fields?: number }) {
  return (
    <LoadingRegion label={fa.loading}>
      <div className="border-border bg-surface rounded-panel grid grid-cols-1 gap-4 border p-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: fields }, (_, index) => (
          <div key={index}>
            <Skeleton className="h-4 w-20" />
            <Skeleton className="mt-2 h-9 w-full" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}

export function SectionSkeleton() {
  return (
    <LoadingRegion label={fa.loading}>
      <Skeleton className="h-7 w-32" />
      <Skeleton className="mt-3 h-24 w-full" />
    </LoadingRegion>
  );
}

/** The crawl page: worker panel with four measures, then two panels, then a table. */
export function CrawlSkeleton() {
  return (
    <LoadingRegion label={fa.loading}>
      <Skeleton className="h-5 w-full max-w-[46rem]" />
      <div className="border-border bg-surface rounded-panel mt-6 border p-4">
        <Skeleton className="h-7 w-32" />
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index}>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-2 h-7 w-28" />
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-28" />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TableSkeleton rows={4} columns={3} />
        <SectionSkeleton />
      </div>
      <div className="mt-6">
        <TableSkeleton rows={3} columns={5} />
      </div>
    </LoadingRegion>
  );
}
