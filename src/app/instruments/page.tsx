import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/States";
import { JalaliDateField } from "@/components/JalaliDateField";
import { prisma } from "@/lib/db";
import { fa } from "@/lib/fa";
import { formatJalali, formatNumber } from "@/lib/time";
import { instrumentsQuery } from "@/lib/apiSchemas";
import { listInstruments, listUnderlyings } from "@/lib/queries/instruments";

// The image build has no database, so a prerender is impossible; these queries are cheap
// by design (08 forbids COUNT(*) on Tick), so per-request rendering is the honest trade.
export const dynamic = "force-dynamic";

type Search = Promise<{ [key: string]: string | string[] | undefined }>;

const FIELD =
  "rounded-control border-border bg-surface text-text min-h-11 w-full border px-2 text-sm leading-[22px] md:min-h-9";
const LABEL = "text-text-muted block text-xs leading-[18px]";

function pageHref(base: Record<string, string>, page: number): string {
  const params = new URLSearchParams(base);
  params.set("page", String(page));
  return `/instruments?${params.toString()}`;
}

async function List({ searchParams }: { searchParams: Search }) {
  const raw = await searchParams;
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" && value !== "") flat[key] = value;
  }
  const parsed = instrumentsQuery.safeParse(flat);
  const input = parsed.success
    ? parsed.data
    : { page: 1, pageSize: 50, sort: "symbol" as const };

  const [page, underlyings] = await Promise.all([
    listInstruments(prisma, input),
    listUnderlyings(prisma),
  ]);

  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const base = Object.fromEntries(
    Object.entries(flat).filter(([key]) => key !== "page"),
  );

  return (
    <div className="space-y-6">
      <form
        className="border-border bg-surface rounded-panel border"
        method="get"
      >
        <details open>
          <summary className="text-text cursor-pointer px-4 py-3 text-sm leading-[22px] font-medium">
            {fa.instruments.filters}
          </summary>
          <div className="grid grid-cols-1 gap-4 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={LABEL} htmlFor="underlying">
                {fa.instruments.underlying}
              </label>
              <select
                id="underlying"
                name="underlying"
                className={FIELD}
                defaultValue={input.underlying ?? ""}
              >
                <option value="">{fa.instruments.all}</option>
                {underlyings.map((row) => (
                  <option key={row.id} value={row.symbol}>
                    {row.symbol} ({row.insCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL} htmlFor="type">
                {fa.instruments.type}
              </label>
              <select
                id="type"
                name="type"
                className={FIELD}
                defaultValue={input.type ?? ""}
              >
                <option value="">{fa.instruments.typeAll}</option>
                <option value="CALL">{fa.instruments.call}</option>
                <option value="PUT">{fa.instruments.put}</option>
              </select>
            </div>

            <div>
              <label className={LABEL} htmlFor="q">
                {fa.instruments.search}
              </label>
              <input
                id="q"
                name="q"
                type="search"
                className={FIELD}
                defaultValue={input.q ?? ""}
              />
            </div>

            <div>
              <label className={LABEL} htmlFor="hasTicks">
                {fa.instruments.hasTicks}
              </label>
              <select
                id="hasTicks"
                name="hasTicks"
                className={FIELD}
                defaultValue={
                  input.hasTicks === undefined ? "" : String(input.hasTicks)
                }
              >
                <option value="">{fa.instruments.hasTicksAll}</option>
                <option value="true">{fa.instruments.hasTicksYes}</option>
                <option value="false">{fa.instruments.hasTicksNo}</option>
              </select>
            </div>

            <div>
              <span className={LABEL}>{fa.instruments.expiryFrom}</span>
              <JalaliDateField
                key={`from-${input.expiryFrom ?? ""}`}
                name="expiryFrom"
                label={fa.instruments.expiryFrom}
                defaultValue={input.expiryFrom}
              />
            </div>

            <div>
              <span className={LABEL}>{fa.instruments.expiryTo}</span>
              <JalaliDateField
                key={`to-${input.expiryTo ?? ""}`}
                name="expiryTo"
                label={fa.instruments.expiryTo}
                defaultValue={input.expiryTo}
              />
            </div>

            <div>
              <label className={LABEL} htmlFor="strikeMin">
                {fa.instruments.strikeMin}
              </label>
              <input
                id="strikeMin"
                name="strikeMin"
                type="number"
                step="500"
                className={FIELD}
                defaultValue={input.strikeMin ?? ""}
              />
            </div>

            <div>
              <label className={LABEL} htmlFor="strikeMax">
                {fa.instruments.strikeMax}
              </label>
              <input
                id="strikeMax"
                name="strikeMax"
                type="number"
                step="500"
                className={FIELD}
                defaultValue={input.strikeMax ?? ""}
              />
            </div>

            <div>
              <label className={LABEL} htmlFor="expiryState">
                {fa.instruments.expiryState}
              </label>
              <select
                id="expiryState"
                name="expiryState"
                className={FIELD}
                defaultValue={input.expiryState ?? ""}
              >
                <option value="">{fa.instruments.expiryStateAll}</option>
                <option value="active">
                  {fa.instruments.expiryStateActive}
                </option>
                <option value="expired">
                  {fa.instruments.expiryStateExpired}
                </option>
              </select>
            </div>

            <div>
              <label className={LABEL} htmlFor="sort">
                {fa.instruments.sort}
              </label>
              <select
                id="sort"
                name="sort"
                className={FIELD}
                defaultValue={input.sort ?? "symbol"}
              >
                <option value="symbol">{fa.instruments.sortSymbol}</option>
                <option value="expiryAsc">
                  {fa.instruments.sortExpiryAsc}
                </option>
                <option value="expiryDesc">
                  {fa.instruments.sortExpiryDesc}
                </option>
              </select>
            </div>

            <div className="flex flex-wrap items-end gap-3 sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                className="rounded-control bg-accent text-on-accent hover:bg-accent-strong min-h-11 px-4 text-sm leading-[22px] font-medium md:min-h-9"
              >
                {fa.applyFilters}
              </button>
              <Link
                href="/instruments"
                className="text-text-muted hover:text-text inline-flex min-h-11 items-center text-sm leading-[22px]"
              >
                {fa.clearFilters}
              </Link>
              <span className="text-text-muted ms-auto text-sm leading-[22px] tabular-nums">
                {formatNumber(page.total)} {fa.instruments.results}
              </span>
            </div>
          </div>
        </details>
      </form>

      {page.total === 0 ? (
        <EmptyState
          title={fa.instruments.noResults}
          hint={fa.instruments.noResultsHint}
        />
      ) : (
        <>
          <DataTable
            caption={fa.instruments.title}
            columns={[
              {
                key: "symbol",
                header: fa.instruments.symbol,
                cell: (row) => (
                  <div>
                    <Link
                      href={`/instruments/${row.id}`}
                      className="text-accent hover:text-accent-strong"
                    >
                      {row.symbol}
                    </Link>
                    {/* Phones scroll the strike column off-screen, so the name carries it too. */}
                    <span className="text-text-muted block text-xs leading-[18px] tabular-nums sm:hidden">
                      {fa.instruments.strike}: {formatNumber(row.strike ?? 0)}
                    </span>
                  </div>
                ),
              },
              {
                key: "type",
                header: fa.instruments.type,
                cell: (row) =>
                  row.optionType === "CALL"
                    ? fa.instruments.call
                    : fa.instruments.put,
              },
              {
                key: "strike",
                header: fa.instruments.strike,
                numeric: true,
                hideBelow: "sm",
                cell: (row) => formatNumber(row.strike ?? 0),
              },
              {
                key: "expiry",
                header:
                  input.sort === "expiryAsc"
                    ? `${fa.instruments.expiry} ↑`
                    : input.sort === "expiryDesc"
                      ? `${fa.instruments.expiry} ↓`
                      : fa.instruments.expiry,
                cell: (row) =>
                  row.expiry ? formatJalali(row.expiry) : fa.contract.unknown,
              },
              {
                key: "tickDays",
                header: fa.instruments.tickDays,
                numeric: true,
                hideBelow: "sm",
                cell: (row) => formatNumber(row.tickDays),
              },
              {
                key: "ticks",
                header: fa.instruments.ticks,
                numeric: true,
                hideBelow: "md",
                cell: (row) => formatNumber(row.ticksTotal),
              },
            ]}
            rows={page.rows}
          />

          <nav className="text-text-muted flex items-center gap-4 text-sm leading-[22px]">
            {input.page > 1 ? (
              <Link
                href={pageHref(base, input.page - 1)}
                className="rounded-control border-border hover:bg-surface-raised text-text inline-flex min-h-11 items-center border px-3 md:min-h-9"
              >
                {fa.instruments.previous}
              </Link>
            ) : null}
            <span className="tabular-nums">
              {fa.instruments.page} {formatNumber(input.page)} /{" "}
              {formatNumber(pages)}
            </span>
            {input.page < pages ? (
              <Link
                href={pageHref(base, input.page + 1)}
                className="rounded-control border-border hover:bg-surface-raised text-text inline-flex min-h-11 items-center border px-3 md:min-h-9"
              >
                {fa.instruments.next}
              </Link>
            ) : null}
          </nav>
        </>
      )}
    </div>
  );
}

export default async function InstrumentsPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  return (
    <PageShell title={fa.instruments.title}>
      <List searchParams={searchParams} />
    </PageShell>
  );
}
