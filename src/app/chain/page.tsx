import { PageShell } from "@/components/PageShell";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/States";
import { TimeField } from "@/components/TimeField";
import { prisma } from "@/lib/db";
import { fa } from "@/lib/fa";
import {
  TEHRAN_OFFSET_MS,
  formatJalali,
  formatNumber,
  formatTehranTime,
} from "@/lib/time";
import { listUnderlyings } from "@/lib/queries/instruments";
import {
  daysForUnderlying,
  expiriesForUnderlying,
} from "@/lib/queries/overview";
import { optionChain, type ChainRow } from "@/lib/queries/ticks";

// The image build has no database, so a prerender is impossible; these queries are cheap
// by design (08 forbids COUNT(*) on Tick), so per-request rendering is the honest trade.
export const dynamic = "force-dynamic";

type Search = Promise<{
  underlying?: string;
  expiry?: string;
  day?: string;
  time?: string;
}>;

type ChainLine = {
  strike: number | null;
  call: ChainRow | null;
  put: ChainRow | null;
};

const FIELD =
  "rounded-control border-border bg-surface text-text min-h-11 w-full border px-2 text-sm leading-[22px] md:min-h-9";
const LABEL = "text-text-muted block text-xs leading-[18px]";

function jalali(isoDate: string): string {
  return formatJalali(new Date(`${isoDate}T12:00:00Z`));
}

const CLOCK = /^(\d{2}):(\d{2})$/;

/** The URL is a boundary: a malformed `time` falls back to the default instead of an invalid Date. */
function isClock(value: string | undefined): value is string {
  const match = value ? CLOCK.exec(value) : null;
  return Boolean(match && Number(match[1]) < 24 && Number(match[2]) < 60);
}

function Leg({ leg }: { leg: ChainRow | null }) {
  if (!leg || leg.price === null) {
    return <span className="text-text-muted">{fa.chain.noTrade}</span>;
  }
  return (
    <span className="tabular-nums">
      {formatNumber(leg.price)}
      {leg.ts ? (
        <span className="text-text-muted block text-xs leading-[18px]">
          {formatTehranTime(leg.ts)}
        </span>
      ) : null}
    </span>
  );
}

export default async function ChainPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  const query = await searchParams;
  const underlyings = await listUnderlyings(prisma);
  const selected =
    underlyings.find((row) => row.symbol === query.underlying) ??
    underlyings.find((row) => row.insCode === query.underlying) ??
    underlyings.find((row) => row.contractsWithTicks > 0) ??
    underlyings[0];

  const [expiries, days] = selected
    ? await Promise.all([
        expiriesForUnderlying(prisma, selected.id),
        daysForUnderlying(prisma, selected.id),
      ])
    : [[], []];

  const expiry =
    expiries.find((row) => row.expiry === query.expiry)?.expiry ??
    expiries[0]?.expiry;
  const day = days.some((row) => row.date === query.day)
    ? query.day!
    : (days.at(-1)?.date ?? "");
  const time = isClock(query.time) ? query.time : "11:30";

  let strikes: ChainLine[] = [];
  let rows: ChainRow[] = [];
  if (selected && expiry && day) {
    const [hour, minute] = time.split(":").map(Number);
    const at = new Date(
      Date.UTC(
        Number(day.slice(0, 4)),
        Number(day.slice(5, 7)) - 1,
        Number(day.slice(8, 10)),
        hour,
        minute,
      ) - TEHRAN_OFFSET_MS,
    );
    rows = await optionChain(prisma, {
      underlyingId: selected.id,
      expiry: new Date(`${expiry}T00:00:00.000Z`),
      at,
    });
    const byStrike = new Map<string, ChainLine>();
    for (const row of rows) {
      const key = String(row.strike ?? "none");
      const entry = byStrike.get(key) ?? {
        strike: row.strike,
        call: null,
        put: null,
      };
      if (row.optionType === "CALL") entry.call = row;
      else entry.put = row;
      byStrike.set(key, entry);
    }
    strikes = [...byStrike.values()];
  }

  return (
    <PageShell title={fa.chain.title}>
      <form className="border-border bg-surface rounded-panel grid grid-cols-1 gap-4 border p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className={LABEL} htmlFor="underlying">
            {fa.chain.underlying}
          </label>
          <select
            id="underlying"
            name="underlying"
            className={FIELD}
            defaultValue={selected?.symbol ?? ""}
          >
            {underlyings.map((row) => (
              <option key={row.id} value={row.symbol}>
                {row.symbol} ({formatNumber(row.contracts)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="expiry">
            {fa.chain.expiry}
          </label>
          <select
            id="expiry"
            name="expiry"
            className={FIELD}
            defaultValue={expiry ?? ""}
          >
            {expiries.length === 0 ? (
              <option value="">{fa.chain.missingExpiry}</option>
            ) : null}
            {expiries.map((row) => (
              <option key={row.expiry} value={row.expiry}>
                {jalali(row.expiry)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="day">
            {fa.chain.day}
          </label>
          <select id="day" name="day" className={FIELD} defaultValue={day}>
            {days.length === 0 ? (
              <option value="">{fa.chain.noDays}</option>
            ) : null}
            {days.map((row) => (
              <option key={row.date} value={row.date}>
                {jalali(row.date)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="time">
            {fa.chain.time}
          </label>
          <TimeField
            id="time"
            name="time"
            defaultValue={time}
            className="justify-end"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="rounded-control bg-accent text-on-accent hover:bg-accent-strong min-h-11 w-full px-3 text-sm leading-[22px] font-medium md:min-h-9"
          >
            {fa.chain.show}
          </button>
        </div>
      </form>

      <p className="text-text-muted mt-3 text-xs leading-[18px]">
        {fa.chain.hint}
      </p>

      <div className="mt-6">
        {underlyings.length === 0 ? (
          <EmptyState title={fa.noData} hint={fa.noDataHint} />
        ) : days.length === 0 ? (
          <EmptyState title={fa.chain.noDays} hint={fa.chain.noDaysHint} />
        ) : strikes.length === 0 ? (
          <EmptyState title={fa.chain.pickFirst} hint={fa.chain.empty} />
        ) : (
          <DataTable
            caption={fa.chain.title}
            columns={[
              {
                key: "call",
                header: fa.chain.call,
                numeric: true,
                cell: (row) => <Leg leg={row.call} />,
              },
              {
                key: "strike",
                header: fa.chain.strike,
                numeric: true,
                cell: (row) => formatNumber(row.strike ?? 0),
              },
              {
                key: "put",
                header: fa.chain.put,
                numeric: true,
                cell: (row) => <Leg leg={row.put} />,
              },
            ]}
            rows={strikes}
          />
        )}
      </div>
    </PageShell>
  );
}
