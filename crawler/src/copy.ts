import { Pool, type PoolClient } from "pg";
import { from as copyFrom } from "pg-copy-streams";
import { finished } from "node:stream/promises";
import { Readable } from "node:stream";

export type TickRow = {
  instrumentId: number;
  ts: Date;
  seq: number;
  price: number;
  volume: number;
  tranNo: number | null;
};

const COPY_COLUMNS = '"instrumentId","ts","seq","price","volume","tranNo"';

function field(value: string | number): string {
  const text = String(value);
  // COPY TEXT format escapes backslash and tab; prices/ids never contain them, dates do not either.
  if (/[\\\t\n]/.test(text)) {
    throw new Error(`COPY field needs escaping: ${text}`);
  }
  return text;
}

export function ticksCopyPayload(rows: TickRow[]): string {
  return rows
    .map((row) =>
      [
        field(row.instrumentId),
        field(row.ts.toISOString()),
        field(row.seq),
        field(row.price),
        field(row.volume),
        row.tranNo === null ? "\\N" : field(row.tranNo),
      ].join("\t"),
    )
    .join("\n");
}

/**
 * Bulk load with COPY: Prisma `createMany` is too slow for tens of millions of tick rows
 * (docs/03). Callers own the transaction, so a half-written day can never be committed.
 */
export async function copyTicks(
  client: PoolClient,
  rows: TickRow[],
): Promise<number> {
  if (rows.length === 0) return 0;
  const payload = `${ticksCopyPayload(rows)}\n`;
  const stream = client.query(
    copyFrom(`COPY "Tick" (${COPY_COLUMNS}) FROM STDIN`),
  );
  const source = Readable.from([payload]);
  const piped = source.pipe(stream);
  await finished(piped);
  return rows.length;
}

export function openPool(connectionString: string): Pool {
  return new Pool({ connectionString, max: 4 });
}

export async function withTransaction<T>(
  client: PoolClient,
  work: () => Promise<T>,
): Promise<T> {
  await client.query("BEGIN");
  try {
    const result = await work();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
