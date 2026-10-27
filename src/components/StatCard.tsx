export function StatCard({
  label,
  value,
  unit,
  hint,
}: {
  label: string;
  value: string;
  unit?: string;
  hint?: string;
}) {
  return (
    <div>
      <dt className="text-text-muted text-sm leading-[22px]">{label}</dt>
      <dd className="text-text mt-1 text-[32px] leading-10 font-medium tabular-nums">
        {value}
        {unit ? (
          <span className="text-text-muted ms-1 text-sm leading-[22px] font-normal">
            {unit}
          </span>
        ) : null}
      </dd>
      {hint ? (
        <p className="text-text-muted mt-1 text-xs leading-[18px]">{hint}</p>
      ) : null}
    </div>
  );
}
