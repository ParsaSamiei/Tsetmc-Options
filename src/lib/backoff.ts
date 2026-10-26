const CAP_MS = 5 * 60 * 1000;

/** attempt 1 → 2s, then 4, 8, … capped at 5 minutes. Jitter is added by the caller. */
export function backoffMs(attempt: number, jitterMs = 0): number {
  const exp = Math.max(0, attempt - 1);
  const base = Math.min(2000 * 2 ** exp, CAP_MS);
  return base + jitterMs;
}
