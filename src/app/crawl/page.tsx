import { CrawlPanel } from "@/components/CrawlPanel";
import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export const metadata = { title: fa.crawl.title };

export default function CrawlPage() {
  return (
    <PageShell title={fa.crawl.title}>
      <p className="text-text-muted mb-6 max-w-[46rem] text-sm leading-[22px]">
        {fa.crawl.intro}
      </p>
      <CrawlPanel />
    </PageShell>
  );
}
