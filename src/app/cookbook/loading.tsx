import { LoadingRegion, Skeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";

/** Matches the cookbook index: intro, conventions, recipes, then grouped endpoint rows. */
export default function CookbookLoading() {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <LoadingRegion label={fa.loading}>
        <Skeleton className="h-8 w-48" />
        <div className="bg-border mt-4 mb-6 h-px" />
        <Skeleton className="h-6 w-full max-w-[46rem]" />
        <Skeleton className="mt-3 h-5 w-full max-w-[30rem]" />

        <div className="mt-10">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="mt-3 h-5 w-full max-w-[46rem]" />
          <Skeleton className="mt-2 h-5 w-full max-w-[42rem]" />
          <Skeleton className="mt-2 h-5 w-full max-w-[38rem]" />
        </div>

        <div className="mt-10">
          <Skeleton className="h-7 w-40" />
          <div className="border-border mt-3 divide-y divide-[color:var(--border)] border-y">
            {[0, 1].map((row) => (
              <div key={row} className="py-4">
                <Skeleton className="h-6 w-64" />
                <Skeleton className="mt-2 h-5 w-full max-w-[40rem]" />
                <Skeleton className="mt-3 h-5 w-72" />
              </div>
            ))}
          </div>
        </div>

        {[0, 1].map((group) => (
          <div key={group} className="mt-10">
            <Skeleton className="h-7 w-44" />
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
