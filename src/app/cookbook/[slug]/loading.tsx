import { LoadingRegion, Skeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";

/** Matches one endpoint page: path, summary, parameter table, try-it panel, answer shape. */
export default function CookbookEndpointLoading() {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <LoadingRegion label={fa.loading}>
        <Skeleton className="h-8 w-56" />
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-6 w-64" />
        </div>
        <Skeleton className="mt-4 h-6 w-full max-w-[46rem]" />
        <Skeleton className="mt-2 h-5 w-full max-w-[34rem]" />

        <div className="border-border bg-surface rounded-panel mt-8 border p-3">
          <Skeleton className="h-5 w-24" />
          <div className="mt-3 flex gap-3">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-20" />
          </div>
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="border-border mt-2 flex gap-3 border-b py-2 last:border-b-0"
            >
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 flex-1" />
              <Skeleton className="h-5 flex-1" />
            </div>
          ))}
        </div>

        <div className="border-border bg-surface rounded-panel mt-6 border p-4">
          <Skeleton className="h-7 w-40" />
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((field) => (
              <div key={field}>
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-2 h-9 w-full" />
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-3">
            <Skeleton className="h-9 w-36" />
            <Skeleton className="h-9 w-32" />
          </div>
          <Skeleton className="mt-5 h-5 w-full max-w-[42rem]" />
          <Skeleton className="mt-3 h-[180px] w-full" />
        </div>

        <div className="mt-8">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="mt-3 h-5 w-full max-w-[40rem]" />
          <Skeleton className="mt-3 h-[160px] w-full max-w-[46rem]" />
        </div>
      </LoadingRegion>
    </main>
  );
}
