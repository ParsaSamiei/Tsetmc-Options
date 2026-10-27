import { PageShell } from "@/components/PageShell";
import {
  ChartSkeleton,
  FiguresSkeleton,
  TableSkeleton,
} from "@/components/Skeleton";
import { fa } from "@/lib/fa";

export default function InstrumentLoading() {
  return (
    <PageShell title={fa.nav.instruments}>
      <div className="space-y-8">
        <FiguresSkeleton count={3} />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ChartSkeleton />
          </div>
          <TableSkeleton rows={3} columns={2} />
        </div>
        <TableSkeleton rows={8} columns={4} />
      </div>
    </PageShell>
  );
}
