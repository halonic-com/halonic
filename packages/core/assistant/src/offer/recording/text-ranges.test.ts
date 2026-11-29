/*
 * Copied from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe,
 * `tooling/record/src/scrub/text-ranges.test.ts`: the `mergeRanges` part, the
 * only part ported.
 */
import { describe, expect, it } from "vitest";
import { mergeRanges } from "./text-ranges.ts";

describe("mergeRanges", () => {
  it("sorts ranges by start", () => {
    expect(
      mergeRanges([
        { start: 10, end: 12 },
        { start: 0, end: 2 },
      ]),
    ).toEqual([
      { start: 0, end: 2 },
      { start: 10, end: 12 },
    ]);
  });

  it("merges overlapping ranges", () => {
    expect(
      mergeRanges([
        { start: 0, end: 5 },
        { start: 3, end: 8 },
      ]),
    ).toEqual([{ start: 0, end: 8 }]);
  });

  it("merges touching ranges", () => {
    expect(
      mergeRanges([
        { start: 0, end: 4 },
        { start: 4, end: 6 },
      ]),
    ).toEqual([{ start: 0, end: 6 }]);
  });

  it("keeps the longer end when one range lies inside another", () => {
    expect(
      mergeRanges([
        { start: 0, end: 10 },
        { start: 2, end: 4 },
      ]),
    ).toEqual([{ start: 0, end: 10 }]);
  });

  it("keeps ranges with a gap between them apart", () => {
    expect(
      mergeRanges([
        { start: 0, end: 2 },
        { start: 3, end: 5 },
      ]),
    ).toHaveLength(2);
  });

  it("returns nothing for no ranges, and doesn't change its input", () => {
    expect(mergeRanges([])).toEqual([]);
    const input = [
      { start: 5, end: 6 },
      { start: 0, end: 1 },
    ];
    mergeRanges(input);
    expect(input[0]).toEqual({ start: 5, end: 6 });
  });
});
