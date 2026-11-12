"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  createChart,
  type BarPrice,
  type DeepPartial,
  type IChartApi,
  type ISeriesApi,
  type MouseEventParams,
  type Time,
  type TimeScaleOptions,
  type UTCTimestamp,
} from "lightweight-charts";
import { ChartSkeleton } from "@/components/Skeleton";
import { ErrorState, Button } from "@/components/States";
import { fa } from "@/lib/fa";
import {
  dailyCandles,
  TIMEFRAMES,
  type DailyBar,
  type TimeframeName,
} from "@/lib/candles";
import { formatJalali, formatNumber } from "@/lib/time";

type Candle = {
  bucketStart: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
};

const DAILY = "D1" as const;
type ChartTimeframe = TimeframeName | typeof DAILY;
const CHART_TIMEFRAMES: ChartTimeframe[] = [...TIMEFRAMES, DAILY];

function timeframeLabel(timeframe: ChartTimeframe): string {
  return timeframe === DAILY
    ? fa.contract.dailyTimeframe
    : fa.contract.timeframeNames[timeframe];
}

/**
 * Charts run left to right even inside the RTL page, so the container is `dir="ltr"` (docs/08).
 * Colours come from the CSS tokens so light and dark themes need no second palette here.
 */
function token(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value === "" ? fallback : value;
}

function tehranClock(epochSeconds: number): string {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(epochSeconds * 1000));
}

/** Daily bars sit at UTC midnight, so a Tehran calendar date is the same day. */
const shortJalali = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  month: "short",
  day: "numeric",
});

function axisTime(epochSeconds: number, daily: boolean): string {
  return daily
    ? shortJalali.format(new Date(epochSeconds * 1000))
    : tehranClock(epochSeconds);
}

function crosshairTime(epochSeconds: number, daily: boolean): string {
  return daily
    ? formatJalali(new Date(epochSeconds * 1000))
    : tehranClock(epochSeconds);
}

/** The candle under the crosshair, written out; without hover it reads the newest candle. */
function CandleReadout({ candle, daily }: { candle: Candle; daily: boolean }) {
  const seconds = new Date(candle.bucketStart).getTime() / 1000;
  const fields: [string, number][] = [
    [fa.contract.open, candle.open],
    [fa.contract.high, candle.high],
    [fa.contract.low, candle.low],
    [fa.contract.close, candle.close],
    [fa.contract.volume, candle.volume],
  ];
  return (
    <p
      dir="rtl"
      className="text-text-muted flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-2 pb-1.5 text-xs leading-[18px]"
    >
      <span className="text-text tabular-nums">
        {crosshairTime(seconds, daily)}
      </span>
      {fields.map(([label, value]) => (
        <span key={label}>
          {label}:{" "}
          <span className="text-text tabular-nums">{formatNumber(value)}</span>
        </span>
      ))}
    </p>
  );
}

export function PriceChart({
  instrumentId,
  day,
}: {
  instrumentId: number;
  day: string;
}) {
  const [timeframe, setTimeframe] = useState<ChartTimeframe>("M1");
  const [rows, setRows] = useState<Candle[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const host = useRef<HTMLDivElement | null>(null);
  // The host only exists once candles have arrived, so chart creation waits for that commit.
  const [hostReady, setHostReady] = useState(false);
  const chart = useRef<IChartApi | null>(null);
  const candles = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumes = useRef<ISeriesApi<"Histogram"> | null>(null);
  // Formatters are installed once per chart, so they read the mode from a ref, not the closure.
  const daily = useRef(false);
  // The crosshair callback is installed once, so it looks rows up through a ref too.
  const byTime = useRef(new Map<number, Candle>());
  const [hovered, setHovered] = useState<Candle | null>(null);

  const attachHost = useCallback((node: HTMLDivElement | null) => {
    host.current = node;
    setHostReady(node !== null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    daily.current = timeframe === DAILY;
    setRows(null);
    setFailed(false);
    setHovered(null);
    const url =
      timeframe === DAILY
        ? `/api/instruments/${instrumentId}/daily`
        : `/api/instruments/${instrumentId}/candles?tf=${timeframe}&from=${day}&to=${day}`;
    fetch(url, { cache: "force-cache" })
      .then((response) =>
        response.ok ? response.json() : Promise.reject(response),
      )
      .then((body: { rows: Candle[] | DailyBar[] }) => {
        if (cancelled) return;
        setRows(
          timeframe === DAILY
            ? dailyCandles(body.rows as DailyBar[], day)
            : (body.rows as Candle[]),
        );
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [instrumentId, timeframe, day, reload]);

  useEffect(() => {
    if (!hostReady || !host.current) return;
    const instance = createChart(host.current, {
      autoSize: true,
      layout: {
        background: {
          type: ColorType.Solid,
          color: token("--surface", "#141F2C"),
        },
        textColor: token("--text-muted", "#93A3B5"),
        fontSize: 12,
      },
      grid: {
        vertLines: { color: `${token("--border", "#263648")}66` },
        horzLines: { color: `${token("--border", "#263648")}66` },
      },
      rightPriceScale: { borderColor: token("--border", "#263648") },
      timeScale: {
        borderColor: token("--border", "#263648"),
        timeVisible: !daily.current,
        secondsVisible: false,
      },
      localization: {
        locale: "fa-IR",
        priceFormatter: (price: BarPrice) => formatNumber(Number(price)),
        timeFormatter: (time: Time) =>
          crosshairTime(Number(time), daily.current),
      },
    });
    // `tickMarkFormatter` is only on the time-based scale options, not the generic ones typed here.
    instance.timeScale().applyOptions({
      tickMarkFormatter: (time: Time) => axisTime(Number(time), daily.current),
    } as DeepPartial<TimeScaleOptions>);
    const onCrosshair = (param: MouseEventParams) => {
      const time = param.time;
      setHovered(
        typeof time === "number" ? (byTime.current.get(time) ?? null) : null,
      );
    };
    instance.subscribeCrosshairMove(onCrosshair);
    chart.current = instance;
    candles.current = instance.addSeries(CandlestickSeries, {
      upColor: token("--up", "#5DB46A"),
      downColor: token("--down", "#E5604D"),
      wickUpColor: token("--up", "#5DB46A"),
      wickDownColor: token("--down", "#E5604D"),
      borderVisible: false,
      priceFormat: { type: "price", precision: 0, minMove: 1 },
    });
    volumes.current = instance.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      // An empty scale id makes this the overlay scale, so volumes never get their own axis.
      priceScaleId: "",
      priceLineVisible: false,
      lastValueVisible: false,
      color: `${token("--chart-2", "#7A93AD")}66`,
    });
    instance.priceScale("").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });
    return () => {
      instance.unsubscribeCrosshairMove(onCrosshair);
      instance.remove();
      chart.current = null;
      candles.current = null;
      volumes.current = null;
    };
  }, [hostReady]);

  useEffect(() => {
    const map = new Map<number, Candle>();
    for (const row of rows ?? []) {
      map.set(new Date(row.bucketStart).getTime() / 1000, row);
    }
    byTime.current = map;
  }, [rows]);

  useEffect(() => {
    if (!chart.current) return;
    const isDaily = timeframe === DAILY;
    chart.current.timeScale().applyOptions({
      timeVisible: !isDaily,
      tickMarkFormatter: (time: Time) => axisTime(Number(time), isDaily),
    } as DeepPartial<TimeScaleOptions>);
  }, [timeframe, hostReady]);

  useEffect(() => {
    if (!candles.current || !volumes.current || rows === null) return;
    candles.current.setData(
      rows.map((row) => ({
        time: (new Date(row.bucketStart).getTime() / 1000) as UTCTimestamp,
        open: row.open,
        high: row.high,
        low: row.low,
        close: row.close,
      })),
    );
    volumes.current.setData(
      rows.map((row) => ({
        time: (new Date(row.bucketStart).getTime() / 1000) as UTCTimestamp,
        value: row.volume,
      })),
    );
    chart.current?.timeScale().fitContent();
  }, [rows, hostReady]);

  return (
    <section aria-label={fa.contract.chart}>
      <div
        className="mb-3 flex flex-wrap gap-2"
        role="group"
        aria-label={fa.contract.timeframes}
      >
        {CHART_TIMEFRAMES.map((tf) => (
          <button
            key={tf}
            type="button"
            onClick={() => setTimeframe(tf)}
            aria-pressed={tf === timeframe}
            className={`rounded-control min-h-11 min-w-14 border px-3 text-sm leading-[22px] font-medium md:min-h-9 ${
              tf === timeframe
                ? "bg-accent text-on-accent border-accent"
                : "border-border text-text hover:bg-surface-raised"
            }`}
          >
            {
              // `bdi` gives the token its own direction, so the Persian page cannot reorder it.
              <bdi>{timeframeLabel(tf)}</bdi>
            }
          </button>
        ))}
      </div>

      {failed ? (
        <ErrorState
          message={fa.loadError}
          action={
            <Button
              type="button"
              onClick={() => setReload((value) => value + 1)}
            >
              {fa.retry}
            </Button>
          }
        />
      ) : rows === null ? (
        <ChartSkeleton />
      ) : rows.length === 0 ? (
        <p className="border-border bg-surface rounded-panel border px-4 py-8 text-center text-sm leading-[22px] text-[color:var(--text-muted)]">
          {timeframe === DAILY
            ? fa.contract.chartDailyEmpty
            : fa.contract.chartEmpty}
        </p>
      ) : (
        <div
          dir="ltr"
          className="border-border bg-surface rounded-panel border p-2"
        >
          <CandleReadout
            candle={hovered ?? rows[rows.length - 1]}
            daily={timeframe === DAILY}
          />
          <div ref={attachHost} className="h-[280px] w-full md:h-[420px]" />
          <p
            dir="rtl"
            className="text-text-muted px-2 pt-1 text-xs leading-[18px]"
          >
            {formatNumber(rows.length)}{" "}
            {timeframe === DAILY ? fa.units.days : fa.units.candles}
            <span className="ms-3">{fa.contract.priceUnit}</span>
          </p>
        </div>
      )}
    </section>
  );
}
