/**
 * The Studio page's first paint (`open-timings.first-page`, HAL-21487), read through WebView2's
 * DevTools port while the measured start runs, and added to the timings table beside the shell's
 * `page loaded` rows.
 */
import type { OpenTimings, TimingRow } from "./parse-timings.ts";

/** The page script that answers the page's paint entries, in ms after the page started loading. */
export const PAINT_SCRIPT = `performance.getEntriesByType("paint").map((entry) => ({ name: entry.name, startTime: entry.startTime }))`;

/** The table's name for each paint entry the page reports; others are skipped. */
const PAINT_STEPS: Readonly<Record<string, string>> = {
  "first-paint": "first paint",
  "first-contentful-paint": "first contentful paint",
};

/** The paint rows in `text`, the JSON the paint script answered; none when it isn't that. */
export function parsePaint(text: string): readonly TimingRow[] {
  let entries: unknown;
  try {
    entries = JSON.parse(text);
  } catch {
    // No reading, as when the page never showed: the table goes without paint rows.
    return [];
  }
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) return [];
    const { name, startTime } = entry as { name?: unknown; startTime?: unknown };
    const step = typeof name === "string" ? PAINT_STEPS[name] : undefined;
    if (step === undefined || typeof startTime !== "number") return [];
    return [{ step, ms: Math.round(startTime) }];
  });
}

/**
 * `timings` with the `paint` rows after its `page loaded` rows. A paint counts from the page's
 * start, so when the shell's `page loaded: webview` step is known, each paint also gets a row
 * from the shell's start: `<paint> after the shell started`.
 */
export function withPaint(timings: OpenTimings, paint: readonly TimingRow[]): OpenTimings {
  if (paint.length === 0) return timings;
  const webview = timings.rows.find((row) => row.step === "page loaded: webview")?.ms;
  const fromShell =
    webview === undefined
      ? []
      : paint.map((row) => ({ step: `${row.step} after the shell started`, ms: webview + row.ms }));
  const after = timings.rows.filter((row) => row.step.startsWith("page loaded")).length;
  const rows = [
    ...timings.rows.slice(0, after),
    ...paint,
    ...fromShell,
    ...timings.rows.slice(after),
  ];
  return { ...timings, rows };
}
