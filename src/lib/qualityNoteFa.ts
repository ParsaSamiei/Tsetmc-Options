import { fa } from "./fa";
import { formatNumber } from "./time";

const templates = fa.quality.noteTemplates;

/**
 * Notes the cleaner counts (`src/lib/clean.ts`): the English sentence starts with a number, the
 * Persian one puts it after the countable word, where an RTL paragraph cannot reorder it.
 */
const counted: { match: RegExp; template: string }[] = [
  {
    match:
      /^(\d+) canceled trade\(s\) dropped; the daily tradeCount excludes them$/,
    template: templates.canceled,
  },
  {
    match:
      /^(\d+) tick\(s\) outside 09:00-12:30 \(session bounds unverified\)$/,
    template: templates.outsideSession,
  },
  {
    match: /^(\d+) possible duplicate\(s\) \(no nTran to disambiguate\)$/,
    template: templates.duplicates,
  },
];

/** Fixed sentences, written by the crawler when it has nothing to count. */
const fixed: { match: RegExp; text: string }[] = [
  {
    match: /^no DailyBar row to compare against$/,
    text: templates.noDailyRow,
  },
  {
    match: /^daily row has trades but no raw tick file$/,
    text: templates.noRawFile,
  },
  { match: /^raw file is missing$/, text: templates.rawFileMissing },
];

/**
 * Persian text for one `QualityReport.notes` entry. The database keeps the notes in English — that
 * column is read by the crawler CLI and the Markdown export too — so the page translates them here
 * instead of at write time. Unknown notes come back unchanged: they are raw parser or HTTP
 * exception messages, and an invented translation would hide the reason the day failed.
 */
export function noteFa(note: string): string {
  const text = note.trim();
  for (const rule of counted) {
    const found = rule.match.exec(text);
    if (found) {
      return rule.template.replace("{n}", formatNumber(Number(found[1])));
    }
  }
  for (const rule of fixed) {
    if (rule.match.test(text)) return rule.text;
  }
  return text;
}
