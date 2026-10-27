"use client";

import { useState } from "react";
import { Button } from "@/components/States";
import { fa } from "@/lib/fa";
import {
  TEHRAN_OFFSET_MS,
  formatJalali,
  formatNumber,
  formatTehranTime,
} from "@/lib/time";

type Answer = {
  price: number | null;
  ts: string | null;
  note: string;
};

/**
 * The course's "what was the price during the quiet gap" question, asked in Tehran wall-clock time
 * and converted at the edge (docs/08: URLs stay Gregorian ISO).
 */
export function LastPriceWidget({
  instrumentId,
  day,
}: {
  instrumentId: number;
  day: string;
}) {
  const [time, setTime] = useState("11:00");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);

  async function ask() {
    const [hour, minute] = time.split(":").map(Number);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return;
    const [year, month, date] = day.split("-").map(Number);
    const utc = new Date(
      Date.UTC(year, month - 1, date, hour, minute) - TEHRAN_OFFSET_MS,
    );
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch(
        `/api/instruments/${instrumentId}/last-price?at=${utc.toISOString()}`,
      );
      if (!response.ok) throw new Error(String(response.status));
      setAnswer((await response.json()) as Answer);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="border-border bg-surface rounded-panel border p-4">
      <h2 className="text-text text-[20px] leading-[28px] font-medium">
        {fa.contract.lastPriceTitle}
      </h2>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor="at"
            className="text-text-muted block text-xs leading-[18px]"
          >
            {fa.contract.lastPriceAt} ({fa.chain.day}:{" "}
            {formatJalali(new Date(`${day}T12:00:00Z`))})
          </label>
          <input
            id="at"
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className="rounded-control border-border bg-surface text-text min-h-11 border px-2 text-sm leading-[22px] md:min-h-9"
          />
        </div>
        <Button
          type="button"
          variant="primary"
          onClick={ask}
          disabled={pending}
        >
          {pending ? fa.loading : fa.contract.lastPriceAsk}
        </Button>
      </div>

      {failed ? (
        <p className="text-danger mt-3 text-sm">{fa.loadError}</p>
      ) : null}
      {answer ? (
        <p className="text-text mt-3 text-sm leading-[22px] tabular-nums">
          {answer.price === null ? (
            fa.contract.lastPriceNone
          ) : (
            <>
              {formatNumber(answer.price)} {fa.units.rials}
              <span className="text-text-muted ms-3">
                {formatTehranTime(new Date(answer.ts as string))}
              </span>
            </>
          )}
        </p>
      ) : null}
      <p className="text-text-muted mt-2 text-xs leading-[18px]">
        {fa.chain.hint}
      </p>
    </section>
  );
}
