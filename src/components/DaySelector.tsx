"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { fa } from "@/lib/fa";
import { formatNumber } from "@/lib/time";

export type DayOption = { date: string; label: string; ticks: number };

/** The picker only lists days that actually have ticks; the URL carries the choice. */
export function DaySelector({ days }: { days: DayOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  if (days.length === 0) return null;

  const selected = params.get("day") ?? days[days.length - 1].date;

  return (
    <div className="min-w-[13rem]">
      <label
        htmlFor="day"
        className="text-text-muted block text-xs leading-[18px]"
      >
        {fa.contract.pickDay}
      </label>
      <select
        id="day"
        name="day"
        value={selected}
        onChange={(event) => {
          const next = new URLSearchParams(params.toString());
          next.set("day", event.target.value);
          router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        }}
        className="rounded-control border-border bg-surface text-text min-h-11 w-full border px-2 text-sm leading-[22px] md:min-h-9"
      >
        {days.map((day) => (
          <option key={day.date} value={day.date}>
            {day.label} ({formatNumber(day.ticks)} {fa.units.ticks})
          </option>
        ))}
      </select>
    </div>
  );
}
