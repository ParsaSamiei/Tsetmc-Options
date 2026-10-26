export type TickCursor = { ts: string; instrumentId: number; seq: number };

/**
 * Cursors are opaque to the client but must survive a page boundary exactly, so they encode the
 * full `(ts, instrumentId, seq)` primary key rather than just a timestamp.
 */
export function encodeTickCursor(value: TickCursor): string {
  const payload = `${value.ts}|${value.instrumentId}|${value.seq}`;
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeTickCursor(raw: string): TickCursor {
  const decoded = Buffer.from(raw, "base64url").toString("utf8");
  const parts = decoded.split("|");
  if (parts.length !== 3) throw new Error("cursor is not a tick cursor");
  const [ts, instrumentId, seq] = parts as [string, string, string];
  const date = new Date(ts);
  if (Number.isNaN(date.getTime()))
    throw new Error("cursor has no valid timestamp");
  if (
    !Number.isInteger(Number(instrumentId)) ||
    !Number.isInteger(Number(seq))
  ) {
    throw new Error("cursor has no valid ids");
  }
  return {
    ts: date.toISOString(),
    instrumentId: Number(instrumentId),
    seq: Number(seq),
  };
}
