import { emptyRejections, type RejectReason } from "./clean";

export type QualityNotes = {
  notes: string[];
  rejected: Record<RejectReason, number>;
};

/**
 * `QualityReport.notes` is one text column, but the course wants rejected counts broken down by
 * reason. Storing a small JSON object keeps the column self-describing; readers must accept plain
 * text written before this format and by `reportMissingRaw`.
 */
export function encodeQualityNotes(value: QualityNotes): string {
  return JSON.stringify({ notes: value.notes, rejected: value.rejected });
}

export function decodeQualityNotes(raw: string | null): QualityNotes {
  if (!raw) return { notes: [], rejected: emptyRejections() };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const notes = Array.isArray(record.notes)
        ? record.notes.filter((n): n is string => typeof n === "string")
        : [];
      const rejected = emptyRejections();
      if (record.rejected && typeof record.rejected === "object") {
        for (const [key, count] of Object.entries(
          record.rejected as Record<string, unknown>,
        )) {
          if (key in rejected && typeof count === "number") {
            rejected[key as RejectReason] = count;
          }
        }
      }
      return { notes, rejected };
    }
  } catch {
    // not JSON: a plain-text note from an older run
  }
  return { notes: [raw], rejected: emptyRejections() };
}

export function sumRejected(
  items: QualityNotes[],
): Record<RejectReason, number> {
  const total = emptyRejections();
  for (const item of items) {
    for (const [reason, count] of Object.entries(item.rejected)) {
      total[reason as RejectReason] += count;
    }
  }
  return total;
}
