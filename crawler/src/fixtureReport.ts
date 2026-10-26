import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseOptionName } from "@/lib/classify";
import {
  isOptionCandidate,
  parseClosingPriceDailyList,
  parseInstrumentsHistoryInDay,
  parseOptionMarketWatch,
} from "@/lib/parse";
import { crawlEta, tickJobsFromBars } from "@/lib/plan";
import {
  underlyingsFromDiscoverDay,
  underlyingsFromWatch,
  unionUnderlyingSeeds,
} from "@/lib/underlying";

export function fixtureRegistryReport(cwd = process.cwd()) {
  const rawDir = path.join(cwd, "fixtures/raw");
  const day = gunzipSync(
    readFileSync(
      path.join(rawDir, "instruments-history-in-day-20261017.json.gz"),
    ),
  ).toString("utf8");
  const rows = parseInstrumentsHistoryInDay(day);
  const options = rows.filter(isOptionCandidate);
  const withName = options.map((row) => ({
    ...row,
    parsed: parseOptionName(row.name),
  }));
  const parsed = withName.filter((row) => row.parsed);
  const hints = new Map<string, number>();
  for (const row of parsed) {
    const hint = row.parsed!.underlyingHint;
    hints.set(hint, (hints.get(hint) ?? 0) + 1);
  }
  const watch = parseOptionMarketWatch(
    gunzipSync(
      readFileSync(path.join(rawDir, "option-market-watch-1.json.gz")),
    ).toString("utf8"),
  );
  const watchSymbols = [...new Set(watch.map((row) => row.uaSymbol))].sort(
    (a, b) => a.localeCompare(b, "fa"),
  );
  const hintNames = [...hints.keys()].sort((a, b) => a.localeCompare(b, "fa"));
  const missingFromWatch = hintNames.filter(
    (name) => !watchSymbols.includes(name),
  );
  const fromDay = underlyingsFromDiscoverDay(rows);
  const fromWatch = underlyingsFromWatch(watch);
  const union = unionUnderlyingSeeds(fromDay.seeds, fromWatch);
  return {
    day: "20261017",
    seen: rows.length,
    candidates: options.length,
    parsedNames: parsed.length,
    unparsedNames: options.length - parsed.length,
    unparsedSamples: withName
      .filter((row) => !row.parsed)
      .slice(0, 8)
      .map((row) => row.name),
    calls: parsed.filter((row) => row.parsed!.optionType === "CALL").length,
    puts: parsed.filter((row) => row.parsed!.optionType === "PUT").length,
    uniqueUnderlyingHints: hintNames,
    hintCount: hintNames.length,
    watchUnderlyings: watchSymbols,
    watchCount: watchSymbols.length,
    hintsMissingFromWatch: missingFromWatch,
    unmatchedHints: fromDay.unmatchedHints,
    unionUnderlyings: union.map((row) => row.symbol),
    unionCount: union.length,
    zharomDaily: (() => {
      const bars = parseClosingPriceDailyList(
        readFileSync(
          path.join(rawDir, "daily-list-option-zharom-0.json"),
          "utf8",
        ),
      );
      const jobs = tickJobsFromBars(bars);
      return {
        insCode: "637801642303120",
        listedDays: bars.length,
        plannedTickJobs: jobs.length,
        eta: crawlEta(jobs.length),
      };
    })(),
  };
}
