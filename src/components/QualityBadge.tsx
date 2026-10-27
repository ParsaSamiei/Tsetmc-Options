import { fa } from "@/lib/fa";

const STATUS: Record<string, { label: string; tone: string; mark: string }> = {
  OK: { label: "قبول", tone: "text-up border-up", mark: "✓" },
  MISMATCH: { label: "عدم تطابق", tone: "text-warn border-warn", mark: "!" },
  MISSING_RAW: {
    label: "فایل خام نیست",
    tone: "text-danger border-danger",
    mark: "✕",
  },
  NO_DAILY: {
    label: "بار روزانه نیست",
    tone: "text-text-muted border-border",
    mark: "–",
  },
  PARSE_ERROR: {
    label: "خطای تجزیه",
    tone: "text-danger border-danger",
    mark: "✕",
  },
};

/**
 * Quality status carries text and a mark, never colour alone (docs/12 accessibility floor).
 */
export function QualityBadge({ status }: { status: string }) {
  const entry = STATUS[status] ?? {
    label: fa.contract.unknown,
    tone: "text-text-muted border-border",
    mark: "–",
  };
  return (
    <span
      className={`rounded-badge inline-flex min-h-6 items-center gap-1 border px-2 text-xs leading-[18px] ${entry.tone}`}
    >
      <span aria-hidden="true">{entry.mark}</span>
      {entry.label}
    </span>
  );
}
