import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

export default function InstrumentsPage() {
  return (
    <PageShell title={fa.nav.instruments}>
      <p className="text-text-muted max-w-[40rem]">
        {fa.placeholder.instruments}
      </p>
    </PageShell>
  );
}
