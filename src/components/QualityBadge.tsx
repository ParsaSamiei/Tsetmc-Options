import { fa } from "@/lib/fa";

const STATUS: Record<string, { tone: string; mark: string }> = {
  OK: { tone: "text-up border-up", mark: "✓" },
  MISMATCH: { tone: "text-warn border-warn", mark: "≠" },
  MISSING_RAW: { tone: "text-danger border-danger", mark: "✕" },
  NO_DAILY: { tone: "text-text-muted border-border", mark: "–" },
  PARSE_ERROR: { tone: "text-danger border-danger", mark: "✕" },
};

/**
 * Quality status carries text and a mark, never colour alone (docs/12 accessibility floor).
 */
export function QualityBadge({ status }: { status: string }) {
  const labels = fa.quality.statusLabels as Record<string, string>;
  const entry = STATUS[status] ?? {
    tone: "text-text-muted border-border",
    mark: "–",
  };
  return (
    <span
      className={`rounded-badge inline-flex min-h-6 items-center gap-1 border px-2 text-xs leading-[18px] ${entry.tone}`}
    >
      <span aria-hidden="true">{entry.mark}</span>
      {labels[status] ?? fa.contract.unknown}
    </span>
  );
}
