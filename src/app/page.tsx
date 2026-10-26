import { PageShell } from "@/components/PageShell";
import { fa } from "@/lib/fa";

const metrics = [
  { label: fa.overview.underlyings },
  { label: fa.overview.contracts },
  { label: fa.overview.daysWithTicks },
  { label: fa.overview.ticks },
] as const;

export default function HomePage() {
  return (
    <PageShell title={fa.overview.title}>
      <p className="text-text max-w-[40rem]">{fa.overview.intro}</p>
      <p className="text-text-muted mt-3 max-w-[40rem]">{fa.overview.status}</p>

      <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label}>
            <dt className="text-text-muted text-sm leading-[22px]">
              {metric.label}
            </dt>
            <dd className="text-text-muted mt-1 text-[32px] leading-10 font-medium">
              {fa.overview.awaiting}
            </dd>
          </div>
        ))}
      </dl>

      <p className="text-text-muted mt-10 text-sm leading-[22px]">
        {fa.overview.next}
      </p>
    </PageShell>
  );
}
