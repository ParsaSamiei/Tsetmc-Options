import { CrawlSkeleton } from "@/components/Skeleton";
import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export default function CrawlLoading() {
  return (
    <PageShell title={fa.crawl.title}>
      <CrawlSkeleton />
    </PageShell>
  );
}
