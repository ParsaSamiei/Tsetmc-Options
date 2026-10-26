import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export default function ChainPage() {
  return (
    <PageShell title={fa.nav.chain}>
      <p className="text-text-muted max-w-[40rem]">{fa.placeholder.chain}</p>
    </PageShell>
  );
}
