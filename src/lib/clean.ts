import { tehranLocalToUtc } from "./time";
import { toYyyymmdd } from "./dates";
import { parseTradeHistory, type RawTick } from "./parse";

export type CleanTick = {
  /** UTC instant of the trade */
  ts: Date;
  /** 0-based order inside the same second (ascending nTran) */
  seq: number;
  price: number;
  volume: number;
  tranNo: number | null;
};

export type RejectReason =
  | "bad_price"
  | "bad_volume"
  | "bad_time"
  | "out_of_session"
  | "duplicate"
  | "canceled";

export type CleanOptions = {
  /**
   * Plausible trading session in Tehran wall-clock, HHMM integers.
   * The real option session bounds are not verified yet, so the default is permissive:
   * ticks outside the *known* cash session are counted in `notes`, not dropped (docs/06).
   */
  sessionStart?: number;
  sessionEnd?: number;
};

export type CleanResult = {
  ticks: CleanTick[];
  rejected: Record<RejectReason, number>;
  rejectedTotal: number;
  /** honest remarks that go into QualityReport.notes */
  notes: string[];
};

const INT_MAX = 2_147_483_647;

export function emptyRejections(): Record<RejectReason, number> {
  return {
    bad_price: 0,
    bad_volume: 0,
    bad_time: 0,
    out_of_session: 0,
    duplicate: 0,
    canceled: 0,
  };
}

function hhmmOf(hEven: number): number {
  const padded = String(hEven).padStart(6, "0");
  return Number(padded.slice(0, 4));
}

/**
 * Turn one raw `tradeHistory` body into ordered, validated ticks.
 * Pure and deterministic: the same bytes always produce the same rows.
 */
export function cleanTradeHistory(
  body: string,
  yyyymmdd: string,
  options: CleanOptions = {},
): CleanResult {
  const rows = parseTradeHistory(body);
  const sessionStart = options.sessionStart ?? 0;
  const sessionEnd = options.sessionEnd ?? 2359;

  const rejected = emptyRejections();
  const notes: string[] = [];
  const seen = new Set<string>();

  let outsideKnownSession = 0;
  let possibleDuplicates = 0;

  // nTran 1 is the first trade of the day; the API returns rows newest-first.
  // A row without nTran keeps the reverse-API position instead of being guessed at.
  const ordered: RawTick[] = rows
    .map((row, index) => ({ row, order: row.nTran ?? rows.length - index }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.row);

  const ymd = toYyyymmdd(yyyymmdd);
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(4, 6));
  const day = Number(ymd.slice(6, 8));

  const perSecondCount = new Map<number, number>();
  const ticks: CleanTick[] = [];

  for (const row of ordered) {
    // TSETMC's daily tradeCount excludes canceled trades: measured on 43 non-empty
    // MISMATCH days, `rows - canceled == dailyTradeCount` on 42 of them. Keep the tick
    // series on the same basis or every day with a cancellation reads as a mismatch.
    if (row.canceled !== 0) {
      rejected.canceled += 1;
      continue;
    }

    if (!Number.isInteger(row.pTran) || row.pTran <= 0) {
      rejected.bad_price += 1;
      continue;
    }
    if (!Number.isInteger(row.qTitTran) || row.qTitTran <= 0) {
      rejected.bad_volume += 1;
      continue;
    }
    if (row.qTitTran > INT_MAX) {
      rejected.bad_volume += 1;
      continue;
    }

    const padded = String(row.hEven).padStart(6, "0");
    const hour = Number(padded.slice(0, 2));
    const minute = Number(padded.slice(2, 4));
    const second = Number(padded.slice(4, 6));
    if (hour > 23 || minute > 59 || second > 59) {
      rejected.bad_time += 1;
      continue;
    }

    const hhmm = hhmmOf(row.hEven);
    if (hhmm < sessionStart || hhmm > sessionEnd) {
      rejected.out_of_session += 1;
      continue;
    }
    if (hhmm < 900 || hhmm > 1230) outsideKnownSession += 1;

    const ts = tehranLocalToUtc(year, month, day, row.hEven);
    const tranNo = Number.isInteger(row.nTran) ? row.nTran : null;

    if (tranNo !== null) {
      const fingerprint = `${ts.toISOString()}|${row.pTran}|${row.qTitTran}|${tranNo}`;
      if (seen.has(fingerprint)) {
        rejected.duplicate += 1;
        continue;
      }
      seen.add(fingerprint);
    } else {
      const fingerprint = `${ts.toISOString()}|${row.pTran}|${row.qTitTran}`;
      if (seen.has(fingerprint)) possibleDuplicates += 1;
      seen.add(fingerprint);
    }

    const secondKey = ts.getTime();
    const seq = perSecondCount.get(secondKey) ?? 0;
    perSecondCount.set(secondKey, seq + 1);

    ticks.push({ ts, seq, price: row.pTran, volume: row.qTitTran, tranNo });
  }

  if (rejected.canceled > 0) {
    notes.push(
      `${rejected.canceled} canceled trade(s) dropped; the daily tradeCount excludes them`,
    );
  }
  if (outsideKnownSession > 0) {
    notes.push(
      `${outsideKnownSession} tick(s) outside 09:00-12:30 (session bounds unverified)`,
    );
  }
  if (possibleDuplicates > 0) {
    notes.push(
      `${possibleDuplicates} possible duplicate(s) (no nTran to disambiguate)`,
    );
  }

  const rejectedTotal = Object.values(rejected).reduce((sum, n) => sum + n, 0);
  return { ticks, rejected, rejectedTotal, notes };
}

/** min/max of the two counts; 1.0 when both are zero. Null when there is no daily row. */
export function matchRatio(
  ticksParsed: number,
  dailyTradeCount: number | null,
): number | null {
  if (dailyTradeCount === null) return null;
  if (ticksParsed === 0 && dailyTradeCount === 0) return 1;
  const max = Math.max(ticksParsed, dailyTradeCount);
  if (max === 0) return 1;
  return Math.min(ticksParsed, dailyTradeCount) / max;
}

export type QualityStatusValue =
  | "OK"
  | "MISMATCH"
  | "MISSING_RAW"
  | "NO_DAILY"
  | "PARSE_ERROR";

/**
 * `dailyTradeCount` is the denominator the Excellent level is measured against.
 * Threshold 0.98 comes from docs/01; a missing daily row is reported, never guessed around.
 */
export function qualityStatus(input: {
  ticksParsed: number;
  dailyTradeCount: number | null;
  hadRaw: boolean;
  parseFailed?: boolean;
  threshold?: number;
}): QualityStatusValue {
  if (input.parseFailed) return "PARSE_ERROR";
  if (!input.hadRaw) {
    return (input.dailyTradeCount ?? 0) > 0 ? "MISSING_RAW" : "OK";
  }
  if (input.dailyTradeCount === null) return "NO_DAILY";
  const ratio = matchRatio(input.ticksParsed, input.dailyTradeCount) ?? 0;
  return ratio >= (input.threshold ?? 0.98) ? "OK" : "MISMATCH";
}
