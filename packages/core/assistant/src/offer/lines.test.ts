import { describe, expect, it } from "vitest";
import { LineIndex } from "./lines.ts";

describe("LineIndex", () => {
  it("names the 1-based line of an offset, a newline belonging to the line it ends", () => {
    const lines = new LineIndex("ab\n\ncd\n");
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((offset) => lines.lineAt(offset))).toEqual([
      1, 1, 1, 2, 3, 3, 3, 4,
    ]);
  });

  it("puts every offset of a text without newlines on line 1", () => {
    expect(new LineIndex("").lineAt(0)).toBe(1);
    expect(new LineIndex("abc").lineAt(2)).toBe(1);
  });

  it("places 50,000 leaks in a 1 MB file in well under a second", () => {
    const leaks = 50_000;
    const line = "Call +1 555 010 0199.";
    const text = Array.from({ length: leaks }, () => line).join("\n");
    const started = performance.now();
    const index = new LineIndex(text);
    const placed = Array.from({ length: leaks }, (_, n) => index.lineAt(n * (line.length + 1) + 5));
    expect(performance.now() - started).toBeLessThan(1000);
    expect(text.length).toBeGreaterThan(1_000_000);
    expect(placed.at(-1)).toBe(leaks);
  });
});
