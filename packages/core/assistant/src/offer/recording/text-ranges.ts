/*
 * Copied from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe,
 * `tooling/record/src/scrub/text-ranges.ts`: `TextRange` and `mergeRanges`,
 * unchanged. `replaceRanges` stays behind: the offer scan only finds, it
 * never replaces.
 */

/** A piece of a string, from `start` up to (not including) `end`. */
export interface TextRange {
  readonly start: number;
  readonly end: number;
}

/** Sorts ranges and merges overlapping or touching ones. */
export function mergeRanges(ranges: readonly TextRange[]): TextRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: TextRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last !== undefined && range.start <= last.end) {
      merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, range.end) };
    } else {
      merged.push(range);
    }
  }
  return merged;
}
