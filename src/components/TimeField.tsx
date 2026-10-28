"use client";

import { useState } from "react";
import { fa } from "@/lib/fa";
import { formatNumber } from "@/lib/time";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MINUTES = Array.from({ length: 60 }, (_, minute) => minute);
const ZERO = formatNumber(0);

const FIELD =
  "rounded-control border-border bg-surface text-text min-h-11 w-[4.5rem] border px-2 text-sm leading-[22px] tabular-nums md:min-h-9";

function twoDigits(value: number): string {
  return formatNumber(value).padStart(2, ZERO);
}

/**
 * Hour and minute are two separate selects in a `dir="ltr"` row, so their order is fixed by the
 * markup. A native `input[type="time"]` lays its segments out by the browser's own direction rules
 * and reads minute-first for some browsers inside an RTL page (docs/08).
 *
 * The value is kept in state and mirrored into a hidden input, so a form still submits `time` as
 * `HH:MM` and callers that need the current value pass `onChange`.
 */
export function TimeField({
  id,
  name,
  defaultValue = "11:00",
  onChange,
  className = "",
}: {
  id: string;
  name?: string;
  defaultValue?: string;
  onChange?: (time: string) => void;
  className?: string;
}) {
  const [time, setTime] = useState(defaultValue);
  const [hour, minute] = time.split(":").map(Number);

  function update(nextHour: number, nextMinute: number) {
    const next = `${String(nextHour).padStart(2, "0")}:${String(nextMinute).padStart(2, "0")}`;
    setTime(next);
    onChange?.(next);
  }

  return (
    <div dir="ltr" className={`flex items-center gap-1 ${className}`}>
      <select
        id={id}
        aria-label={fa.units.hours}
        value={hour}
        onChange={(event) => update(Number(event.target.value), minute)}
        className={FIELD}
      >
        {HOURS.map((value) => (
          <option key={value} value={value}>
            {twoDigits(value)}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="text-text-muted">
        :
      </span>
      <select
        id={`${id}-minute`}
        aria-label={fa.units.minutes}
        value={minute}
        onChange={(event) => update(hour, Number(event.target.value))}
        className={FIELD}
      >
        {MINUTES.map((value) => (
          <option key={value} value={value}>
            {twoDigits(value)}
          </option>
        ))}
      </select>
      {name ? <input type="hidden" name={name} value={time} /> : null}
    </div>
  );
}
