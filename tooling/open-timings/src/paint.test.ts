import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { parsePaint, withPaint } from "./paint.ts";
import { parseTimings } from "./parse-timings.ts";

const log = [
  "2026-11-29T11:00:01Z timings: the first page loaded after the shell started: webview 900 ms, page 300 ms (1200 ms in all)",
  "2026-11-29T11:00:05Z timings: the agent host started beside the shell: start 4000 ms (4000 ms in all)",
  "2026-11-29T11:00:06Z timings: the first page loaded after the shell started: webview 1 ms, page 1 ms (2 ms in all)",
].join("\n");

const paint =
  '[{"name":"first-paint","startTime":410.6},{"name":"first-contentful-paint","startTime":450}]';

verifies("open-timings.first-page", () => {
  describe("the first page and its paint", () => {
    it("reads the first page line as rows before the agent host's, the first one only", () => {
      expect(parseTimings(log).rows).toEqual([
        { step: "page loaded", ms: 1200 },
        { step: "page loaded: webview", ms: 900 },
        { step: "page loaded: page", ms: 300 },
        { step: "start", ms: 4000 },
      ]);
    });

    it("adds the paint rows after the page's, and from the shell's start", () => {
      expect(withPaint(parseTimings(log), parsePaint(paint)).rows).toEqual([
        { step: "page loaded", ms: 1200 },
        { step: "page loaded: webview", ms: 900 },
        { step: "page loaded: page", ms: 300 },
        { step: "first paint", ms: 411 },
        { step: "first contentful paint", ms: 450 },
        { step: "first paint after the shell started", ms: 1311 },
        { step: "first contentful paint after the shell started", ms: 1350 },
        { step: "start", ms: 4000 },
      ]);
    });

    it("adds only the paint rows when the shell's line is missing", () => {
      const rows = withPaint(parseTimings(""), parsePaint(paint)).rows;
      expect(rows.map((row) => row.step)).toEqual(["first paint", "first contentful paint"]);
    });

    it("adds no rows for entries it can't read", () => {
      expect(parsePaint("not json")).toEqual([]);
      expect(parsePaint('{"name":"first-paint"}')).toEqual([]);
      expect(parsePaint('[{"name":"largest-contentful-paint","startTime":1},null]')).toEqual([]);
    });
  });
});
