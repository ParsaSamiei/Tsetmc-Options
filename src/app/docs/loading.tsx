import { LoadingRegion, Skeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";

/** Matches the documents index: title, two intro lines, then grouped rows. */
export default function DocsLoading() {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <LoadingRegion label={fa.loading}>
        <Skeleton className="h-8 w-48" />
        <div className="bg-border mt-4 mb-6 h-px" />
        <Skeleton className="h-6 w-full max-w-[46rem]" />
        <Skeleton className="mt-3 h-5 w-full max-w-[34rem]" />
        {[0, 1].map((group) => (
          <div key={group} className="mt-10">
            <Skeleton className="h-7 w-40" />
            <div className="border-border mt-3 divide-y divide-[color:var(--border)] border-y">
              {[0, 1, 2].map((row) => (
                <div key={row} className="py-4">
                  <Skeleton className="h-6 w-56" />
                  <Skeleton className="mt-2 h-5 w-full max-w-[38rem]" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </LoadingRegion>
    </main>
  );
}
