import { FilterSkeleton, TableSkeleton } from "@/components/Skeleton";
import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export default function InstrumentsLoading() {
  return (
    <PageShell title={fa.instruments.title}>
      <FilterSkeleton fields={7} />
      <div className="mt-6">
        <TableSkeleton rows={15} columns={6} />
      </div>
    </PageShell>
  );
}
