export type LocalWindow = { startMinutes: number; endMinutes: number };

const ENTRY_RE = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/;

/**
 * `CRAWL_SCHEDULE` is a comma-separated list of daily windows in the laptop's LOCAL time,
 * e.g. "22:00-07:00,13:00-18:00". A window may cross midnight. An empty schedule always allows.
 */
export function parseSchedule(raw: string | undefined): LocalWindow[] {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") return [];
  const windows: LocalWindow[] = [];
  for (const token of trimmed.split(",")) {
    const match = ENTRY_RE.exec(token.trim());
    if (!match) throw new Error(`bad CRAWL_SCHEDULE entry: "${token}"`);
    const startMinutes = Number(match[1]) * 60 + Number(match[2]);
    const endMinutes = Number(match[3]) * 60 + Number(match[4]);
    if (startMinutes > 1439 || endMinutes > 1439) {
      throw new Error(`bad CRAWL_SCHEDULE entry: "${token}"`);
    }
    windows.push({ startMinutes, endMinutes });
  }
  return windows;
}

export function isWithinSchedule(
  windows: LocalWindow[],
  now = new Date(),
): boolean {
  if (windows.length === 0) return true;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return windows.some((window) => {
    if (window.startMinutes <= window.endMinutes) {
      return minutes >= window.startMinutes && minutes < window.endMinutes;
    }
    // crosses midnight, e.g. 22:00-07:00
    return minutes >= window.startMinutes || minutes < window.endMinutes;
  });
}

export function formatSchedule(windows: LocalWindow[]): string {
  if (windows.length === 0) return "always";
  return windows
    .map(
      (window) =>
        `${String(Math.floor(window.startMinutes / 60)).padStart(2, "0")}:` +
        `${String(window.startMinutes % 60).padStart(2, "0")}-` +
        `${String(Math.floor(window.endMinutes / 60)).padStart(2, "0")}:` +
        `${String(window.endMinutes % 60).padStart(2, "0")}`,
    )
    .join(",");
}
