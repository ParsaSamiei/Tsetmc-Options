"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { fa } from "@/lib/fa";

type Field = {
  n: string;
  t: string;
  pk?: boolean;
  fk?: boolean;
  /** Logical foreign key: references Instrument.id but no Prisma relation is declared. */
  logical?: boolean;
  uq?: boolean;
  nullable?: boolean;
};

type Group = "registry" | "data" | "crawl";

type Model = {
  name: string;
  group: Group;
  x: number;
  y: number;
  fields: Field[];
  foot?: string;
};

/** The nine tables of prisma/schema.prisma, laid out in three columns. */
const MODELS: Model[] = [
  {
    name: "Underlying",
    group: "registry",
    x: 30,
    y: 46,
    fields: [
      { n: "id", t: "Int", pk: true },
      { n: "insCode", t: "String", uq: true },
      { n: "symbol", t: "String" },
      { n: "name", t: "String", nullable: true },
    ],
  },
  {
    name: "Instrument",
    group: "registry",
    x: 30,
    y: 236,
    fields: [
      { n: "id", t: "Int", pk: true },
      { n: "insCode", t: "String", uq: true },
      { n: "symbol", t: "String" },
      { n: "name", t: "String", nullable: true },
      { n: "optionType", t: "OptionType", nullable: true },
      { n: "underlyingId", t: "Int", fk: true, nullable: true },
      { n: "strike", t: "Int", nullable: true },
      { n: "expiry", t: "Date", nullable: true },
      { n: "contractSize", t: "Int", nullable: true },
      { n: "typeCode", t: "String", nullable: true },
      { n: "firstTradeDay", t: "Date", nullable: true },
      { n: "lastTradeDay", t: "Date", nullable: true },
      { n: "createdAt", t: "DateTime" },
    ],
    foot: "@@index(underlyingId, expiry)",
  },
  {
    name: "DailyBar",
    group: "data",
    x: 430,
    y: 46,
    fields: [
      { n: "instrumentId", t: "Int", pk: true, fk: true },
      { n: "date", t: "Date", pk: true },
      { n: "priceFirst", t: "Int", nullable: true },
      { n: "priceLast", t: "Int", nullable: true },
      { n: "priceClose", t: "Int", nullable: true },
      { n: "priceHigh", t: "Int", nullable: true },
      { n: "priceLow", t: "Int", nullable: true },
      { n: "volume", t: "BigInt", nullable: true },
      { n: "tradeCount", t: "Int", nullable: true },
    ],
    foot: "PK (instrumentId, date) · @@index(date)",
  },
  {
    name: "Tick",
    group: "data",
    x: 430,
    y: 338,
    fields: [
      { n: "instrumentId", t: "Int", pk: true, logical: true },
      { n: "ts", t: "Timestamptz", pk: true },
      { n: "seq", t: "Int", pk: true },
      { n: "price", t: "Int" },
      { n: "volume", t: "Int" },
      { n: "tranNo", t: "Int", nullable: true },
    ],
    foot: "PK (instrumentId, ts, seq)",
  },
  {
    name: "Candle",
    group: "data",
    x: 430,
    y: 560,
    fields: [
      { n: "instrumentId", t: "Int", pk: true, fk: true },
      { n: "timeframe", t: "Timeframe", pk: true },
      { n: "bucketStart", t: "Timestamptz", pk: true },
      { n: "open", t: "Int" },
      { n: "high", t: "Int" },
      { n: "low", t: "Int" },
      { n: "close", t: "Int" },
      { n: "volume", t: "BigInt" },
      { n: "trades", t: "Int" },
    ],
    foot: "PK (instrumentId, timeframe, bucketStart)",
  },
  {
    name: "QualityReport",
    group: "data",
    x: 430,
    y: 872,
    fields: [
      { n: "instrumentId", t: "Int", pk: true, fk: true },
      { n: "date", t: "Date", pk: true },
      { n: "status", t: "QualityStatus" },
      { n: "ticksParsed", t: "Int" },
      { n: "ticksRejected", t: "Int" },
      { n: "dailyTradeCount", t: "Int", nullable: true },
      { n: "matchRatio", t: "Float", nullable: true },
      { n: "notes", t: "String", nullable: true },
      { n: "computedAt", t: "DateTime" },
    ],
    foot: "PK (instrumentId, date) · @@index(status)",
  },
  {
    name: "CrawlJob",
    group: "crawl",
    x: 860,
    y: 46,
    fields: [
      { n: "id", t: "Int", pk: true },
      { n: "key", t: "String", uq: true },
      { n: "kind", t: "JobKind" },
      { n: "insCode", t: "String", nullable: true },
      { n: "date", t: "Date", nullable: true },
      { n: "status", t: "JobStatus" },
      { n: "attempts", t: "Int" },
      { n: "nextRunAt", t: "DateTime" },
      { n: "httpStatus", t: "Int", nullable: true },
      { n: "lastError", t: "String", nullable: true },
      { n: "createdAt", t: "DateTime" },
      { n: "updatedAt", t: "DateTime" },
      { n: "finishedAt", t: "DateTime", nullable: true },
    ],
    foot: "@@index(status, kind, nextRunAt)",
  },
  {
    name: "RawFile",
    group: "crawl",
    x: 860,
    y: 470,
    fields: [
      { n: "id", t: "Int", pk: true },
      { n: "kind", t: "JobKind" },
      { n: "insCode", t: "String", nullable: true },
      { n: "date", t: "Date", nullable: true },
      { n: "path", t: "String" },
      { n: "bytes", t: "Int" },
      { n: "sha256", t: "String" },
      { n: "httpStatus", t: "Int" },
      { n: "fetchedAt", t: "DateTime" },
    ],
    foot: "UQ (kind, insCode, date)",
  },
  {
    name: "CrawlControl",
    group: "crawl",
    x: 860,
    y: 760,
    fields: [
      { n: "id", t: "Int", pk: true },
      { n: "desiredState", t: "CrawlDesiredState" },
      { n: "kinds", t: "JobKind[]" },
      { n: "blocked", t: "Boolean" },
      { n: "blockedReason", t: "String", nullable: true },
      { n: "workerState", t: "String", nullable: true },
      { n: "currentJobKey", t: "String", nullable: true },
      { n: "heartbeatAt", t: "DateTime", nullable: true },
      { n: "postProgress", t: "Json", nullable: true },
      { n: "updatedAt", t: "DateTime" },
    ],
  },
];

const RELATIONS: { from: string; to: string; fk: string; logical?: boolean }[] =
  [
    { from: "Underlying", to: "Instrument", fk: "underlyingId" },
    { from: "Instrument", to: "DailyBar", fk: "instrumentId" },
    { from: "Instrument", to: "Tick", fk: "instrumentId", logical: true },
    { from: "Instrument", to: "Candle", fk: "instrumentId" },
    { from: "Instrument", to: "QualityReport", fk: "instrumentId" },
  ];

const ENUMS: [string, string[]][] = [
  ["OptionType", ["CALL", "PUT"]],
  ["JobKind", ["DISCOVER_DAY", "INSTRUMENT_INFO", "DAILY_HISTORY", "TICKS"]],
  ["JobStatus", ["PENDING", "RUNNING", "DONE", "FAILED", "SKIPPED"]],
  [
    "QualityStatus",
    ["OK", "MISMATCH", "MISSING_RAW", "NO_DAILY", "PARSE_ERROR"],
  ],
  ["Timeframe", ["M1", "M5", "M15", "H1"]],
  ["CrawlDesiredState", ["RUNNING", "PAUSED"]],
];

const GROUP_COLOR: Record<Group, string> = {
  registry: "var(--accent)",
  data: "var(--chart-2)",
  crawl: "var(--warn)",
};

const GROUP_LABELS: { group: Group; x: number }[] = [
  { group: "registry", x: 30 },
  { group: "data", x: 430 },
  { group: "crawl", x: 860 },
];

const CANVAS_W = 1210;
const CANVAS_H = 1170;
const CARD_W = 320;

type Anchor = { x: number; y: number; w: number; h: number };

type Wire = {
  key: string;
  d: string;
  logical: boolean;
  on: boolean;
  dim: boolean;
  one: [number, number];
  many: [number, number];
  mid: [number, number];
  fk: string;
};

/** Persian prose with `code` spans rendered as LTR inline code. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <code
            key={i}
            dir="ltr"
            className="bg-surface-raised text-text rounded-badge px-1 py-px font-mono text-[0.85em]"
          >
            {part}
          </code>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export function SchemaDiagram() {
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [anchors, setAnchors] = useState<Record<string, Anchor>>({});
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  const measure = useCallback(() => {
    const next: Record<string, Anchor> = {};
    for (const m of MODELS) {
      const el = cardRefs.current[m.name];
      if (el) {
        next[m.name] = {
          x: el.offsetLeft,
          y: el.offsetTop,
          w: el.offsetWidth,
          h: el.offsetHeight,
        };
      }
    }
    setAnchors(next);
  }, []);

  useLayoutEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    let alive = true;
    // Vazirmatn swaps in after first paint and changes card heights.
    document.fonts?.ready.then(() => {
      if (alive) measure();
    });
    return () => {
      alive = false;
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const focus = pinned ?? hovered;
  const related = new Set<string>();
  if (focus) {
    related.add(focus);
    for (const r of RELATIONS) {
      if (r.from === focus) related.add(r.to);
      if (r.to === focus) related.add(r.from);
    }
  }

  const wires: Wire[] = [];
  for (const r of RELATIONS) {
    const a = anchors[r.from];
    const b = anchors[r.to];
    if (!a || !b) continue;
    const vertical = r.from === "Underlying" && r.to === "Instrument";
    let p1: [number, number];
    let p2: [number, number];
    let c1: [number, number];
    let c2: [number, number];
    let one: [number, number];
    let many: [number, number];
    if (vertical) {
      p1 = [a.x + a.w / 2, a.y + a.h];
      p2 = [b.x + b.w / 2, b.y];
      c1 = [p1[0], p1[1] + 24];
      c2 = [p2[0], p2[1] - 24];
      one = [p1[0] + 8, p1[1] + 14];
      many = [p2[0] + 8, p2[1] - 8];
    } else {
      p1 = [a.x + a.w, a.y + a.h / 2];
      p2 = [b.x, b.y + b.h / 2];
      const dx = Math.max(40, (p2[0] - p1[0]) * 0.5);
      c1 = [p1[0] + dx, p1[1]];
      c2 = [p2[0] - dx, p2[1]];
      one = [p1[0] + 6, p1[1] - 6];
      many = [p2[0] - 14, p2[1] - 6];
    }
    const on = focus !== null && (r.from === focus || r.to === focus);
    wires.push({
      key: `${r.from}-${r.to}`,
      d: `M ${p1[0]} ${p1[1]} C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`,
      logical: Boolean(r.logical),
      on,
      dim: focus !== null && !on,
      one,
      many,
      mid: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2],
      fk: r.fk,
    });
  }

  const togglePin = (name: string) =>
    setPinned((p) => (p === name ? null : name));

  return (
    <div>
      <div className="text-text-muted mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="text-warn font-bold">{fa.schema.markers.pk}</span>
          {fa.schema.legend.pk}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="text-accent font-bold">{fa.schema.markers.fk}</span>
          {fa.schema.legend.fk}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="text-chart-2 font-bold">{fa.schema.markers.uq}</span>
          {fa.schema.legend.uq}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="font-mono">؟</span>
          {fa.schema.legend.nullable}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="border-border inline-block w-5 border-t-2" />
          {fa.schema.legend.declared}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="border-border inline-block w-5 border-t-2 border-dashed" />
          {fa.schema.legend.logical}
        </span>
        {GROUP_LABELS.map((g) => (
          <span key={g.group} className="inline-flex items-center gap-1.5">
            <span
              className="rounded-badge inline-block h-2.5 w-2.5"
              style={{ background: GROUP_COLOR[g.group] }}
            />
            {fa.schema.groups[g.group]}
          </span>
        ))}
      </div>

      <div
        dir="ltr"
        aria-label={fa.schema.title}
        className="border-border rounded-panel overflow-x-auto border"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, var(--border) 1px, transparent 0)",
          backgroundSize: "22px 22px",
        }}
        onClick={() => setPinned(null)}
      >
        <div className="relative" style={{ width: CANVAS_W, height: CANVAS_H }}>
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {wires.map((w) => (
              <g
                key={w.key}
                opacity={w.dim ? 0.18 : 1}
                className="transition-opacity duration-150"
              >
                <path
                  d={w.d}
                  fill="none"
                  stroke={w.on ? "var(--accent)" : "var(--border)"}
                  strokeWidth={w.on ? 2.6 : 1.6}
                  strokeDasharray={w.logical ? "5 4" : undefined}
                />
                <text
                  x={w.one[0]}
                  y={w.one[1]}
                  fontSize={11}
                  fontWeight={w.on ? 700 : 400}
                  fill={w.on ? "var(--accent)" : "var(--text-muted)"}
                  className="font-mono"
                >
                  1
                </text>
                <text
                  x={w.many[0]}
                  y={w.many[1]}
                  fontSize={11}
                  fontWeight={w.on ? 700 : 400}
                  fill={w.on ? "var(--accent)" : "var(--text-muted)"}
                  className="font-mono"
                >
                  N
                </text>
                <text
                  x={w.mid[0]}
                  y={w.mid[1] - 5}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={w.on ? 700 : 400}
                  fill={w.on ? "var(--accent)" : "var(--text-muted)"}
                  className="font-mono"
                >
                  {w.fk}
                </text>
              </g>
            ))}
          </svg>

          {GROUP_LABELS.map((g) => (
            <div
              key={g.group}
              className="text-text-muted absolute text-[11px] font-bold"
              style={{ left: g.x, top: 22 }}
            >
              {fa.schema.groups[g.group]}
            </div>
          ))}

          {MODELS.map((m) => {
            const dim = focus !== null && !related.has(m.name);
            const ring =
              focus !== null && related.has(m.name) ? true : pinned === m.name;
            return (
              <div
                key={m.name}
                ref={(el) => {
                  cardRefs.current[m.name] = el;
                }}
                role="button"
                tabIndex={0}
                aria-pressed={pinned === m.name}
                aria-label={`${m.name} — ${fa.schema.tables[m.name]}`}
                className="border-border bg-surface rounded-panel absolute cursor-pointer border border-t-[3px] transition-opacity duration-150"
                style={{
                  left: m.x,
                  top: m.y,
                  width: CARD_W,
                  borderTopColor: GROUP_COLOR[m.group],
                  opacity: dim ? 0.32 : 1,
                  boxShadow: ring ? "0 0 0 2px var(--accent)" : undefined,
                }}
                onMouseEnter={() => {
                  if (!pinned) setHovered(m.name);
                }}
                onMouseLeave={() => {
                  if (!pinned) setHovered(null);
                }}
                onFocus={() => {
                  if (!pinned) setHovered(m.name);
                }}
                onBlur={() => {
                  if (!pinned) setHovered(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  togglePin(m.name);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    togglePin(m.name);
                  }
                }}
              >
                <div className="border-border border-b px-3 pt-2 pb-1.5">
                  <div dir="ltr" className="font-mono text-sm font-bold">
                    {m.name}
                  </div>
                  <div
                    dir="rtl"
                    className="text-text-muted mt-0.5 text-right text-[11px] leading-4"
                  >
                    {fa.schema.tables[m.name]}
                  </div>
                </div>
                <div className="py-1">
                  {m.fields.map((f) => (
                    <div
                      key={f.n}
                      dir="ltr"
                      className="flex items-center gap-1.5 px-3 py-px font-mono text-xs leading-[18px]"
                    >
                      <span className="inline-flex w-14 shrink-0 items-center gap-1">
                        {f.pk && (
                          <span className="text-warn text-[10px] font-bold">
                            {fa.schema.markers.pk}
                          </span>
                        )}
                        {f.fk && (
                          <span className="text-accent text-[10px] font-bold">
                            {fa.schema.markers.fk}
                          </span>
                        )}
                        {f.logical && (
                          <span className="text-accent text-[10px] font-bold opacity-60">
                            {fa.schema.markers.logical}
                          </span>
                        )}
                        {f.uq && (
                          <span className="text-chart-2 text-[10px] font-bold">
                            {fa.schema.markers.uq}
                          </span>
                        )}
                      </span>
                      <span
                        className={`flex-1 truncate ${f.pk ? "font-bold" : ""} ${
                          f.fk || f.logical ? "text-accent" : ""
                        }`}
                      >
                        {f.n}
                        {f.nullable && (
                          <span className="text-text-muted opacity-60">؟</span>
                        )}
                      </span>
                      <span className="text-text-muted text-[11px]">{f.t}</span>
                    </div>
                  ))}
                </div>
                {m.foot && (
                  <div
                    dir="ltr"
                    className="border-border text-text-muted border-t border-dashed px-3 py-1 font-mono text-[10.5px]"
                  >
                    {m.foot}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <h2 className="text-text mt-6 mb-3 text-base font-medium">
        {fa.schema.enumsTitle}
      </h2>
      <div
        className="grid gap-2.5"
        style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}
      >
        {ENUMS.map(([name, values]) => (
          <div
            key={name}
            className="border-border bg-surface rounded-panel border px-3 py-2.5"
          >
            <div dir="ltr" className="font-mono text-xs font-bold">
              {name}
            </div>
            <div className="text-text-muted mb-1.5 text-[11px]">
              {fa.schema.enumNames[name]}
            </div>
            <div dir="ltr" className="flex flex-wrap gap-1">
              {values.map((v) => (
                <span
                  key={v}
                  className="bg-surface-raised text-text-muted rounded-badge px-1.5 py-px font-mono text-[10.5px]"
                >
                  {v}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="text-text-muted mt-6 max-w-[60rem] text-sm leading-[24px]">
        <h2 className="text-text mb-2 text-base font-medium">
          {fa.schema.notesTitle}
        </h2>
        {fa.schema.notes.map((note, i) => (
          <p key={i} className="mb-2">
            <RichText text={note} />
          </p>
        ))}
        <p className="text-xs">
          <RichText text={fa.schema.hint} />
        </p>
      </div>
    </div>
  );
}
