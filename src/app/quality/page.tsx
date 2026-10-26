import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export default function QualityPage() {
  return (
    <PageShell title={fa.nav.quality}>
      <p className="text-text-muted max-w-[40rem]">{fa.placeholder.quality}</p>
    </PageShell>
  );
}
