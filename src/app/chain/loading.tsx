import { FilterSkeleton, TableSkeleton } from "@/components/Skeleton";
import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export default function ChainLoading() {
  return (
    <PageShell title={fa.chain.title}>
      <FilterSkeleton />
      <div className="mt-6">
        <TableSkeleton rows={8} columns={3} />
      </div>
    </PageShell>
  );
}
