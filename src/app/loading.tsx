import { LoadingRegion, Skeleton } from "@/components/Skeleton";
import { fa } from "@/lib/fa";

export default function HomeLoading() {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <LoadingRegion label={fa.loading}>
        <Skeleton className="h-8 w-40" />
        <div className="bg-border mt-4 mb-6 h-px" />
        <Skeleton className="h-6 w-full max-w-xl" />
        <Skeleton className="mt-3 h-5 w-full max-w-lg" />
        <div className="mt-8 grid grid-cols-2 gap-6 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index}>
              <Skeleton className="h-4 w-20" />
              <Skeleton className="mt-2 h-10 w-28" />
            </div>
          ))}
        </div>
      </LoadingRegion>
    </main>
  );
}
