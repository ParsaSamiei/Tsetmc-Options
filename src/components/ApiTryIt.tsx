"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/States";
import { InlineCode, Prose } from "@/components/Prose";
import { JalaliDateField } from "@/components/JalaliDateField";
import { TimeField } from "@/components/TimeField";
import { fa } from "@/lib/fa";
import { TEHRAN_OFFSET_MS, formatNumber } from "@/lib/time";
import {
  bodyLabels,
  curlCommand,
  initialValues,
  paramLabels,
  requestUrl,
  type BodySpec,
  type EndpointSpec,
  type ParamSpec,
  type Values,
} from "@/lib/cookbook";

const FIELD =
  "rounded-control border-border bg-surface text-text min-h-11 w-full min-w-0 border px-3 text-sm leading-[22px] md:min-h-9";

/** Enough rows to read on screen; the full answer stays one `curl` away. */
const MAX_SHOWN = 20_000;

type Answer = {
  status: number;
  ok: boolean;
  ms: number;
  bytes: number;
  rows: number | null;
  body: string;
  parsed: boolean;
};

/** A parameter or body field label, looked up by name in `fa.cookbook.endpoints`. */
type Labeled = { label: string; hint: string };

function labeled(
  table: Record<string, Labeled> | undefined,
  name: string,
): Labeled | undefined {
  return table?.[name];
}

type InstrumentHit = {
  id: number;
  symbol: string;
  optionType: string | null;
  strike: number | null;
  expiry: string | null;
  underlyingSymbol: string | null;
  ticksTotal?: number;
};

type UnderlyingHit = { id: number; symbol: string; name: string | null };

function rowsOf(data: unknown): Record<string, unknown>[] | null {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === "object") {
    for (const value of Object.values(data)) {
      if (Array.isArray(value)) return value as Record<string, unknown>[];
    }
  }
  return null;
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

/** Tehran wall clock on the page, UTC on the wire (docs/08). */
function tehranToIso(day: string, time: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = (time || "11:00").split(":").map(Number);
  if (
    [year, month, date, hour, minute].some((value) => !Number.isFinite(value))
  ) {
    return "";
  }
  return new Date(
    Date.UTC(
      year as number,
      (month as number) - 1,
      date as number,
      hour as number,
      minute as number,
    ) - TEHRAN_OFFSET_MS,
  ).toISOString();
}

/**
 * A request builder and a live answer, for one endpoint.
 *
 * Only GETs run here: a POST would move the crawl queue or the worker, so those pages show the
 * `curl` command instead and point at `/crawl`, which previews and asks before writing (docs/00).
 */
export function ApiTryIt({ spec }: { spec: EndpointSpec }) {
  const [values, setValues] = useState<Values>(() => initialValues(spec));
  const [epoch, setEpoch] = useState(0);
  const [underlyings, setUnderlyings] = useState<UnderlyingHit[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<InstrumentHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [seedFailed, setSeedFailed] = useState(false);
  const [underlyingFailed, setUnderlyingFailed] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [pending, setPending] = useState(false);
  const [offline, setOffline] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    setOrigin(window.location.origin);
    return () => {
      alive.current = false;
    };
  }, []);

  const has = useCallback(
    (kind: ParamSpec["kind"]) =>
      spec.params.some((param) => param.kind === kind),
    [spec],
  );
  const named = useCallback(
    (name: string) => spec.params.find((param) => param.name === name),
    [spec],
  );

  /**
   * The busiest day this contract has — the first answer a reader sees should have rows in it.
   * Days come back oldest first, so a tie picks the newer day.
   */
  const loadDays = useCallback(async (instrumentId: number) => {
    try {
      const data = await getJson(`/api/instruments/${instrumentId}/days`);
      let best: { date: string; ticks: number } | null = null;
      for (const row of rowsOf(data) ?? []) {
        const date = row["date"];
        const ticks = Number(row["ticks"] ?? 0);
        if (typeof date !== "string") continue;
        if (!best || ticks >= best.ticks)
          best = { date: date.slice(0, 10), ticks };
      }
      return best?.date;
    } catch {
      return undefined;
    }
  }, []);

  /** Fill in what the panel can only learn from the live data: an instrument, a day, an underlying. */
  useEffect(() => {
    if (!spec.runnable) return;
    let cancelled = false;

    async function seed() {
      const next: Values = {};
      const wantsDate = Boolean(named("date"));
      const wantsExpiry = Boolean(named("expiry"));
      const wantsUnderlying = has("underlying");
      const wantsInstrument = has("instrument");

      if (wantsUnderlying) {
        try {
          const data = await getJson("/api/underlyings");
          if (!cancelled) {
            setUnderlyings((rowsOf(data) ?? []) as unknown as UnderlyingHit[]);
          }
        } catch {
          if (!cancelled) {
            setUnderlyings([]);
            setUnderlyingFailed(true);
          }
        }
      }

      const needsContract =
        wantsInstrument || wantsDate || wantsExpiry || wantsUnderlying;
      let contract: InstrumentHit | undefined;
      if (needsContract) {
        try {
          // The first page of contracts with ticks, then the busiest one: a demo that answers with
          // a single row teaches nothing.
          const data = await getJson(
            "/api/instruments?hasTicks=true&pageSize=20",
          );
          for (const row of rowsOf(data) ?? []) {
            const hit = row as unknown as InstrumentHit;
            const ticks = Number(hit.ticksTotal ?? 0);
            if (!contract || ticks > Number(contract.ticksTotal ?? 0))
              contract = hit;
          }
        } catch {
          if (!cancelled) setSeedFailed(true);
        }
      }

      if (contract && wantsInstrument) {
        next.id = String(contract.id);
        if (!cancelled) setPicked(contract.symbol);
      }
      if (contract && wantsUnderlying) {
        const symbol = contract.underlyingSymbol;
        if (symbol) next.underlying = symbol;
      }
      if (contract && wantsExpiry && contract.expiry) {
        next.expiry = contract.expiry.slice(0, 10);
      }

      let day: string | undefined;
      const at = spec.params.find((param) => param.kind === "datetime");
      if (contract && (wantsDate || at)) {
        day = await loadDays(contract.id);
      }
      if (day && wantsDate) next.date = day;
      if (day && at) next[`${at.name}:day`] = day;

      if (!cancelled && Object.keys(next).length > 0) {
        setValues((current) => ({ ...current, ...next }));
        setEpoch((value) => value + 1);
      }
    }

    void seed();
    return () => {
      cancelled = true;
    };
  }, [spec, named, has, loadDays]);

  const effective: Values = useMemo(() => {
    const out: Values = { ...values };
    for (const param of spec.params) {
      if (param.kind !== "datetime") continue;
      out[param.name] = tehranToIso(
        out[`${param.name}:day`] ?? "",
        out[`${param.name}:time`] ?? "11:00",
      );
    }
    return out;
  }, [spec, values]);

  const url = origin ? requestUrl(spec, effective, origin) : spec.path;
  const curl = origin ? curlCommand(spec, effective, origin) : "";

  function set(name: string, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function choose(contract: InstrumentHit) {
    set("id", String(contract.id));
    setPicked(contract.symbol);
    setMatches(null);
    setSearch("");
    if (named("underlying") && contract.underlyingSymbol) {
      set("underlying", contract.underlyingSymbol);
    }
    if (named("expiry") && contract.expiry) {
      set("expiry", contract.expiry.slice(0, 10));
    }
    const when = spec.params.find((param) => param.kind === "datetime");
    if (named("date") || when) {
      const day = await loadDays(contract.id);
      if (!day) return;
      if (named("date")) set("date", day);
      if (when) {
        set(`${when.name}:day`, day);
        setEpoch((value) => value + 1);
      }
    }
  }

  async function find() {
    const q = search.trim();
    if (!q) {
      setMatches(null);
      return;
    }
    setSearching(true);
    try {
      const data = await getJson(
        `/api/instruments?q=${encodeURIComponent(q)}&pageSize=8`,
      );
      setMatches((rowsOf(data) ?? []) as unknown as InstrumentHit[]);
    } catch {
      setMatches([]);
    } finally {
      setSearching(false);
    }
  }

  async function run() {
    setPending(true);
    setOffline(false);
    const started = performance.now();
    try {
      const response = await fetch(url, { cache: "no-store" });
      const raw = await response.text();
      const ms = Math.max(1, Math.round(performance.now() - started));
      let parsed = false;
      let body = raw;
      let rows: number | null = null;
      try {
        const data: unknown = JSON.parse(raw);
        parsed = true;
        rows = rowsOf(data)?.length ?? null;
        body = JSON.stringify(data, null, 2);
      } catch {
        parsed = false;
      }
      if (!alive.current) return;
      setAnswer({
        status: response.status,
        ok: response.ok,
        ms,
        bytes: new TextEncoder().encode(raw).length,
        rows,
        body,
        parsed,
      });
    } catch {
      if (alive.current) setOffline(true);
    } finally {
      if (alive.current) setPending(false);
    }
  }

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setCopied(null);
    }
  }

  const paramText = (name: string) => labeled(paramLabels(spec.slug), name);
  const bodyText = (name: string) => labeled(bodyLabels(spec.slug), name);

  const shown = answer
    ? answer.body.length > MAX_SHOWN
      ? answer.body.slice(0, MAX_SHOWN)
      : answer.body
    : "";
  const cut = answer ? answer.body.length > MAX_SHOWN : false;

  return (
    <section
      aria-label={fa.cookbook.try.title}
      className="border-border bg-surface rounded-panel mt-6 border p-4"
    >
      <h2 className="text-text text-[20px] leading-[28px] font-medium">
        {fa.cookbook.try.title}
      </h2>

      {spec.params.length === 0 && !spec.body ? (
        <p className="text-text-muted mt-2 text-sm leading-[22px]">
          {fa.cookbook.try.noParams}
        </p>
      ) : (
        <>
          <h3 className="text-text mt-4 text-sm leading-[22px] font-medium">
            {spec.body ? fa.cookbook.try.body : fa.cookbook.try.params}
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {spec.params.map((param) => (
              <ParamField
                key={`${param.name}-${param.kind === "datetime" || param.kind === "date" ? epoch : 0}`}
                underlyingFailed={underlyingFailed}
                param={param}
                label={paramText(param.name)}
                value={values[param.name] ?? ""}
                values={values}
                underlyings={underlyings}
                picked={picked}
                search={search}
                searching={searching}
                matches={matches}
                onChange={(name, value) => set(name, value)}
                onSearch={setSearch}
                onFind={() => void find()}
                onPick={(contract) => void choose(contract)}
                onClear={() => {
                  set("id", "");
                  setPicked(null);
                }}
              />
            ))}
            {spec.body?.map((field) => (
              <BodyField
                key={field.name}
                field={field}
                label={bodyText(field.name)}
                value={values[field.name] ?? ""}
                onChange={(value) => set(field.name, value)}
              />
            ))}
          </div>
        </>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {spec.runnable ? (
          <Button
            type="button"
            variant="primary"
            onClick={run}
            disabled={pending}
          >
            {pending ? fa.cookbook.try.running : fa.cookbook.try.run}
          </Button>
        ) : null}
        {Object.keys(values).length > 0 ? (
          <Button
            type="button"
            onClick={() => {
              setValues(initialValues(spec));
              setPicked(null);
              setMatches(null);
              setAnswer(null);
              setCopied(null);
            }}
          >
            {fa.cookbook.try.reset}
          </Button>
        ) : null}
      </div>

      {!spec.runnable ? (
        <div className="border-warn rounded-panel bg-surface-raised mt-4 border-s-2 p-3">
          <p className="text-warn text-sm leading-[22px] font-medium">
            {fa.cookbook.try.writeTitle}
          </p>
          <p className="text-text-muted mt-1 max-w-[46rem] text-xs leading-[18px]">
            <Prose text={fa.cookbook.try.writeHint} />
          </p>
        </div>
      ) : null}

      {seedFailed ? (
        <p className="text-warn mt-3 text-xs leading-[18px]">
          {fa.cookbook.try.seedFailed}
        </p>
      ) : null}

      <hr className="border-border mt-5 mb-4" />

      <h3 className="text-text text-sm leading-[22px] font-medium">
        {fa.cookbook.try.url}
      </h3>
      <p className="text-text-muted mt-1 text-xs leading-[18px]">
        {fa.cookbook.baseUrl}:{" "}
        <bdi dir="ltr" className="font-mono">
          {origin || "…"}
        </bdi>
      </p>
      <div className="mt-2 flex flex-wrap items-start gap-2">
        <bdi
          dir="ltr"
          className="text-text rounded-badge bg-surface-raised max-w-full min-w-0 overflow-x-auto px-2 py-1 font-mono text-[13px] whitespace-nowrap"
        >
          {url}
        </bdi>
        <Button type="button" onClick={() => void copy("url", url)}>
          {copied === "url" ? fa.cookbook.try.copied : fa.cookbook.try.copy}
        </Button>
        <Button
          type="button"
          onClick={() => void copy("curl", curl || `curl '${url}'`)}
        >
          {copied === "curl"
            ? fa.cookbook.try.copied
            : fa.cookbook.try.copyCurl}
        </Button>
      </div>

      <pre
        dir="ltr"
        className="border-border text-text-muted rounded-panel mt-3 overflow-x-auto border p-3 font-mono text-[13px] leading-5"
      >
        {curl || `curl '${url}'`}
      </pre>

      <h3 className="text-text mt-5 text-sm leading-[22px] font-medium">
        {fa.cookbook.try.result}
      </h3>

      {offline ? (
        <p className="text-danger mt-2 text-sm leading-[22px]" role="alert">
          {fa.cookbook.try.failed}
        </p>
      ) : null}

      {answer ? (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
            <div>
              <dt className="text-text-muted text-xs leading-[18px]">
                {fa.cookbook.try.status}
              </dt>
              <dd
                className={`mt-1 text-[16px] leading-[26px] font-medium tabular-nums ${
                  answer.ok ? "text-up" : "text-danger"
                }`}
              >
                <bdi dir="ltr">{answer.status}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-text-muted text-xs leading-[18px]">
                {fa.cookbook.try.took}
              </dt>
              <dd className="text-text mt-1 text-[16px] leading-[26px] tabular-nums">
                {formatNumber(answer.ms)}{" "}
                <span className="text-text-muted text-xs">
                  {fa.cookbook.try.msUnit}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-text-muted text-xs leading-[18px]">
                {fa.cookbook.try.size}
              </dt>
              <dd className="text-text mt-1 text-[16px] leading-[26px] tabular-nums">
                {answer.bytes < 1024 ? (
                  <>
                    {formatNumber(answer.bytes)}{" "}
                    <span className="text-text-muted text-xs">
                      {fa.units.bytes}
                    </span>
                  </>
                ) : (
                  <>
                    {formatNumber(Math.round(answer.bytes / 102.4) / 10)}{" "}
                    <span className="text-text-muted text-xs">
                      {fa.cookbook.try.kbUnit}
                    </span>
                  </>
                )}
              </dd>
            </div>
            {answer.rows !== null ? (
              <div>
                <dt className="text-text-muted text-xs leading-[18px]">
                  {fa.cookbook.try.rows}
                </dt>
                <dd className="text-text mt-1 text-[16px] leading-[26px] tabular-nums">
                  {formatNumber(answer.rows)}
                </dd>
              </div>
            ) : null}
          </dl>
          {!answer.parsed ? (
            <p className="text-warn mt-3 text-xs leading-[18px]">
              {fa.cookbook.try.invalidJson}
            </p>
          ) : null}
          {cut ? (
            <p className="text-text-muted mt-3 text-xs leading-[18px]">
              {fa.cookbook.try.truncated}
            </p>
          ) : null}
          <pre
            dir="ltr"
            className="border-border text-text rounded-panel mt-3 max-h-[28rem] overflow-auto border p-3 font-mono text-[13px] leading-5"
          >
            {shown}
          </pre>
        </>
      ) : (
        <p className="text-text-muted mt-2 text-sm leading-[22px]">
          {fa.cookbook.try.idle}
        </p>
      )}
    </section>
  );
}

function Label({
  label,
  param,
  htmlFor,
}: {
  label?: Labeled;
  param: { required?: boolean; default?: string };
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="text-text-muted mb-1 block text-xs leading-[18px]"
    >
      <span className="text-text">{label?.label ?? ""}</span>
      <span className="mx-1" aria-hidden="true">
        ·
      </span>
      {param.required ? fa.cookbook.try.required : fa.cookbook.try.optional}
      {param.default ? (
        <>
          <span className="mx-1" aria-hidden="true">
            ·
          </span>
          {fa.cookbook.try.defaultPrefix} <InlineCode text={param.default} />
        </>
      ) : null}
    </label>
  );
}

function Hint({ hint }: { hint?: string }) {
  if (!hint) return null;
  return (
    <p className="text-text-muted mt-1 text-xs leading-[18px]">
      <Prose text={hint} />
    </p>
  );
}

function ParamField({
  param,
  label,
  value,
  values,
  underlyings,
  picked,
  underlyingFailed,
  search,
  searching,
  matches,
  onChange,
  onSearch,
  onFind,
  onPick,
  onClear,
}: {
  param: ParamSpec;
  label?: Labeled;
  value: string;
  values: Values;
  underlyings: UnderlyingHit[] | null;
  picked: string | null;
  search: string;
  underlyingFailed: boolean;
  searching: boolean;
  matches: InstrumentHit[] | null;
  onChange: (name: string, value: string) => void;
  onSearch: (value: string) => void;
  onFind: () => void;
  onPick: (contract: InstrumentHit) => void;
  onClear: () => void;
}) {
  const id = `try-${param.name}`;

  if (param.kind === "instrument") {
    return (
      <div className="sm:col-span-2 lg:col-span-3">
        <Label label={label} param={param} htmlFor={id} />
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={id}
            dir="ltr"
            className={`${FIELD} max-w-[22rem]`}
            placeholder={fa.cookbook.try.instrumentSearch}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onFind();
              }
            }}
          />
          <Button type="button" onClick={onFind}>
            {fa.cookbook.try.pickInstrument}
          </Button>
          {picked ? (
            <span className="text-text text-sm leading-[22px]">
              <InlineCode text={picked} />{" "}
              <bdi dir="ltr" className="text-text-muted">
                id={value || "—"}
              </bdi>
              <button
                type="button"
                onClick={onClear}
                className="text-accent hover:text-accent-strong ms-3 text-xs"
              >
                {fa.cookbook.try.clear}
              </button>
            </span>
          ) : null}
        </div>
        <Hint hint={label?.hint} />
        {matches && matches.length === 0 ? (
          <p className="text-text-muted mt-2 text-xs leading-[18px]">
            {fa.cookbook.try.instrumentPickEmpty}
          </p>
        ) : null}
        {matches && matches.length > 0 ? (
          <ul className="border-border mt-2 max-h-56 overflow-auto border">
            {matches.map((contract) => (
              <li
                key={contract.id}
                className="border-border border-b last:border-b-0"
              >
                <button
                  type="button"
                  onClick={() => onPick(contract)}
                  className="hover:bg-surface-raised text-text flex w-full flex-wrap items-center gap-2 px-3 py-2 text-start text-sm leading-[22px]"
                >
                  <InlineCode text={contract.symbol} />
                  <span className="text-text-muted text-xs">
                    {contract.optionType === "CALL"
                      ? fa.instruments.call
                      : contract.optionType === "PUT"
                        ? fa.instruments.put
                        : ""}
                  </span>
                  {contract.strike !== null ? (
                    <span className="text-text-muted text-xs tabular-nums">
                      {formatNumber(contract.strike)}
                    </span>
                  ) : null}
                  <bdi
                    dir="ltr"
                    className="text-text-muted font-mono text-[13px]"
                  >
                    id={contract.id}
                  </bdi>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {searching ? (
          <p className="text-text-muted mt-2 text-xs">
            {fa.cookbook.try.loading}
          </p>
        ) : null}
      </div>
    );
  }

  if (param.kind === "underlying") {
    return (
      <div>
        <Label label={label} param={param} htmlFor={id} />
        <select
          id={id}
          className={FIELD}
          value={value}
          onChange={(event) => onChange(param.name, event.target.value)}
        >
          <option value="">{fa.cookbook.try.clear}</option>
          {(underlyings ?? []).map((row) => (
            <option key={row.id} value={row.symbol}>
              {row.symbol}
            </option>
          ))}
        </select>
        {underlyings === null ? (
          <p className="text-text-muted mt-1 text-xs leading-[18px]">
            {fa.cookbook.try.loading}
          </p>
        ) : null}
        {underlyingFailed ? (
          <p className="text-warn mt-1 text-xs leading-[18px]">
            {fa.cookbook.try.underlyingLoadError}
          </p>
        ) : null}
        <Hint hint={label?.hint} />
      </div>
    );
  }

  if (param.kind === "date") {
    return (
      <div>
        <JalaliDateField
          key={`${param.name}-field`}
          label={label?.label ?? param.name}
          defaultValue={value || undefined}
          onChange={(iso) => onChange(param.name, iso ?? "")}
        />
        <Hint hint={label?.hint} />
      </div>
    );
  }

  if (param.kind === "datetime") {
    const day = values[`${param.name}:day`] ?? "";
    return (
      <div className="sm:col-span-2">
        <Label label={label} param={param} />
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[12rem] flex-1">
            <JalaliDateField
              key={`${param.name}-day`}
              label={fa.cookbook.try.dayLabel}
              defaultValue={day || undefined}
              onChange={(iso) => onChange(`${param.name}:day`, iso ?? "")}
            />
          </div>
          <div>
            <span className="text-text-muted mb-1 block text-xs leading-[18px]">
              {fa.cookbook.try.timeLabel}
            </span>
            <TimeField
              id={id}
              defaultValue="11:00"
              onChange={(time) => onChange(`${param.name}:time`, time)}
            />
          </div>
        </div>
        {value ? (
          <p className="text-text-muted mt-1 text-xs leading-[18px]">
            <bdi dir="ltr" className="font-mono">
              {value}
            </bdi>
          </p>
        ) : null}
        <Hint hint={label?.hint} />
      </div>
    );
  }

  if (param.kind === "enum" || param.kind === "boolean") {
    const options =
      param.kind === "boolean" ? ["true", "false"] : (param.options ?? []);
    return (
      <div>
        <Label label={label} param={param} htmlFor={id} />
        <select
          id={id}
          className={FIELD}
          value={value}
          onChange={(event) => onChange(param.name, event.target.value)}
        >
          <option value="">{fa.cookbook.try.clear}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <Hint hint={label?.hint} />
      </div>
    );
  }

  return (
    <div>
      <Label label={label} param={param} htmlFor={id} />
      <input
        id={id}
        dir="ltr"
        inputMode={param.kind === "number" ? "numeric" : undefined}
        className={`${FIELD} ${param.kind === "number" ? "tabular-nums" : ""}`}
        value={value}
        onChange={(event) => onChange(param.name, event.target.value)}
      />
      <Hint hint={label?.hint} />
    </div>
  );
}

function BodyField({
  field,
  label,
  value,
  onChange,
}: {
  field: BodySpec;
  label?: Labeled;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `body-${field.name}`;
  // A boolean body field is a choice, not a string to type: an empty value means "leave it out".
  const choices =
    field.options ?? (field.kind === "boolean" ? ["true", "false"] : undefined);
  return (
    <div>
      <Label label={label} param={field} htmlFor={id} />
      {choices ? (
        <select
          id={id}
          className={FIELD}
          value={value}
          multiple={field.kind === "list"}
          onChange={(event) =>
            onChange(
              field.kind === "list"
                ? [...event.target.selectedOptions]
                    .map((option) => option.value)
                    .join(",")
                : event.target.value,
            )
          }
        >
          {field.kind === "list" ? null : (
            <option value="">{fa.cookbook.try.clear}</option>
          )}
          {choices.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          dir="ltr"
          type="text"
          className={FIELD}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <Hint hint={label?.hint} />
    </div>
  );
}
