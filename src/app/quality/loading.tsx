import { PageShell } from "@/components/PageShell";
import { Skeleton, TableSkeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";

export default function QualityLoading() {
  return (
    <PageShell title={fa.quality.title}>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <Skeleton className="h-7 w-40" />
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="mt-4 flex items-center justify-between gap-6"
            >
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-5 w-20" />
            </div>
          ))}
          <Skeleton className="mt-8 h-7 w-28" />
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="mt-4 flex items-center justify-between gap-6"
            >
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-5 w-24" />
            </div>
          ))}
        </div>
        <div>
          <Skeleton className="h-7 w-44" />
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="mt-3">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="mt-1 h-2 w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-8">
        <Skeleton className="mb-3 h-7 w-36" />
        <TableSkeleton rows={10} columns={5} />
      </div>
    </PageShell>
  );
}
