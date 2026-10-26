import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export default function CrawlPage() {
  return (
    <PageShell title={fa.nav.crawl}>
      <p className="text-text-muted max-w-[40rem]">{fa.placeholder.crawl}</p>
    </PageShell>
  );
}
