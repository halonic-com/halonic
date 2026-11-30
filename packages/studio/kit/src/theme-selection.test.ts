import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { css } from "./test/theme-colours.spec.ts";
import { blockBody } from "./test/theme-file.spec.ts";

/*
 * The utilities that keep a List row's high-contrast outline over its cells (HAL-22197). What the
 * List puts where is in list/list-row-outline.test.tsx, and a browser reads the painted outline in
 * e2e/list-row-outline.spec.ts.
 */

const edge = "var(--color-border-control)";

/** A cell's part of the outline with more contrast: the inset shadows of one utility. */
function edgesOf(utility: string): string {
  return blockBody(blockBody(css, `@utility ${utility}`), "@media (prefers-contrast: more)");
}

verifies("kit.list", () => {
  // A positioned cell, the bar's or a flush row's line's, used to cover the row's outline (HAL-22197).
  it("puts a row's cells under its own outline in forced colours, but for the cell with keyboard focus", () => {
    const row = blockBody(css, "@utility selected-forced-row");
    expect(blockBody(row, "@media (forced-colors: active)")).toContain("isolation: isolate;");
    // Only there: with more contrast a row isn't a stacking context in every WebKit.
    expect(row).not.toContain("prefers-contrast");

    const cell = blockBody(css, "@utility selected-outline-under");
    const forced = blockBody(cell, "@media (forced-colors: active)");
    expect(forced).toContain("position: relative;");
    expect(forced).toContain("z-index: -1;");
    // Back over the outline with keyboard focus on it, so its focus ring stays whole.
    expect(blockBody(forced, "@variant focus-visible")).toContain("z-index: 0;");
    expect(cell).not.toContain("prefers-contrast");
  });

  it("draws the outline on the cells with more contrast, each its part of the row's edge", () => {
    expect(edgesOf("selected-outline-whole")).toContain(`box-shadow: inset 0 0 0 1px ${edge};`);
    const start = edgesOf("selected-outline-start");
    const middle = edgesOf("selected-outline-middle");
    const end = edgesOf("selected-outline-end");
    for (const part of [start, middle, end]) {
      expect(part).toContain(`inset 0 1px 0 0 ${edge}`);
      expect(part).toContain(`inset 0 -1px 0 0 ${edge}`);
    }
    expect(start).toContain(`inset 1px 0 0 0 ${edge}`);
    expect(start).not.toContain("inset -1px 0");
    expect(end).toContain(`inset -1px 0 0 0 ${edge}`);
    expect(end).not.toContain("inset 1px 0");
    expect(middle).not.toContain("1px 0 0 0");
  });
});
