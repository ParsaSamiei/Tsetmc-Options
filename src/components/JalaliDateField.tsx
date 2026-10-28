"use client";

import { useState } from "react";
import { fa } from "@/lib/fa";
import {
  formatNumber,
  formatYear,
  jalaliMonth,
  jalaliToIso,
  toJalali,
} from "@/lib/time";

const FIELD =
  "rounded-control border-border bg-surface text-text min-h-11 min-w-0 flex-1 border px-2 text-sm leading-[22px] md:min-h-9";

/** The dataset starts in 1401 (`DailyBar` 2022-08-22); expiries sit a few years ahead. */
const FIRST_YEAR = 1401;

function splitIso(iso: string | undefined): {
  year: string;
  month: string;
  day: string;
} {
  if (!iso) return { year: "", month: "", day: "" };
  const { year, month, day } = toJalali(new Date(`${iso}T12:00:00Z`));
  return { year: String(year), month: String(month), day: String(day) };
}

/**
 * URLs and API bodies keep Gregorian ISO dates (docs/08), so the field shows the Persian calendar
 * in three selects and reports the converted day — through a hidden input when a form owns it, or
 * through `onChange` when the caller keeps the state.
 */
export function JalaliDateField({
  name,
  label,
  defaultValue,
  onChange,
}: {
  name?: string;
  label: string;
  defaultValue?: string;
  onChange?: (iso: string | null) => void;
}) {
  const initial = splitIso(defaultValue);
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [day, setDay] = useState(initial.day);

  const thisYear = toJalali(new Date()).year;
  const years: number[] = [];
  for (let value = FIRST_YEAR; value <= thisYear + 4; value += 1) {
    years.push(value);
  }
  // A URL may point at an older day than the offered window; keep it selectable.
  if (year && !years.includes(Number(year))) years.unshift(Number(year));

  const days =
    year && month ? jalaliMonth(Number(year), Number(month)).days : 0;
  const iso =
    year && month && day
      ? jalaliToIso(Number(year), Number(month), Number(day))
      : null;

  function emit(nextYear: string, nextMonth: string, nextDay: string) {
    onChange?.(
      nextYear && nextMonth && nextDay
        ? jalaliToIso(Number(nextYear), Number(nextMonth), Number(nextDay))
        : null,
    );
  }

  function pickYear(next: string) {
    setYear(next);
    if (!next) {
      setMonth("");
      setDay("");
      emit("", "", "");
      return;
    }
    let nextDay = day;
    const max = month ? jalaliMonth(Number(next), Number(month)).days : 0;
    if (month && day && Number(day) > max) {
      nextDay = String(max);
      setDay(nextDay);
    }
    emit(next, month, nextDay);
  }

  function pickMonth(next: string) {
    setMonth(next);
    if (!next) {
      setDay("");
      emit(year, "", "");
      return;
    }
    let nextDay = day;
    const max = year ? jalaliMonth(Number(year), Number(next)).days : 0;
    if (year && day && Number(day) > max) {
      nextDay = String(max);
      setDay(nextDay);
    }
    emit(year, next, nextDay);
  }

  function pickDay(next: string) {
    setDay(next);
    emit(year, month, next);
  }

  return (
    <>
      <div
        role="group"
        aria-label={label}
        className="flex flex-row-reverse gap-2"
      >
        <select
          aria-label={fa.jalaliDate.year}
          className={FIELD}
          value={year}
          onChange={(event) => pickYear(event.target.value)}
        >
          <option value="">{fa.jalaliDate.year}</option>
          {years.map((value) => (
            <option key={value} value={value}>
              {formatYear(value)}
            </option>
          ))}
        </select>
        <select
          aria-label={fa.jalaliDate.month}
          className={FIELD}
          value={month}
          disabled={!year}
          onChange={(event) => pickMonth(event.target.value)}
        >
          <option value="">{fa.jalaliDate.month}</option>
          {fa.months.map((monthName, index) => (
            <option key={monthName} value={index + 1}>
              {monthName}
            </option>
          ))}
        </select>
        <select
          aria-label={fa.jalaliDate.day}
          className={FIELD}
          value={day}
          disabled={!year || !month}
          onChange={(event) => pickDay(event.target.value)}
        >
          <option value="">{fa.jalaliDate.day}</option>
          {Array.from({ length: days }, (_, index) => index + 1).map(
            (value) => (
              <option key={value} value={value}>
                {formatNumber(value)}
              </option>
            ),
          )}
        </select>
      </div>
      {name ? <input type="hidden" name={name} value={iso ?? ""} /> : null}
    </>
  );
}
