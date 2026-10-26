import { LoadingRegion, Skeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";

export default function InstrumentsLoading() {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 lg:px-8">
      <LoadingRegion label={fa.loading}>
        <Skeleton className="h-8 w-32" />
        <div className="bg-border mt-4 mb-6 h-px" />
        <Skeleton className="h-5 w-full max-w-lg" />
      </LoadingRegion>
    </main>
  );
}
