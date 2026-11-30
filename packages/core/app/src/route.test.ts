import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import type { Route } from "./boundary-schema.ts";
import { formatRoute, parseRoute } from "./route.ts";

/** The problem's kind for `text`, or `undefined` when it parses. */
function problemKind(text: string): string | undefined {
  const parsed = parseRoute(text);
  return parsed.ok ? undefined : parsed.error.kind;
}

verifies("app.navigation-routes", () => {
  describe("the route text form", () => {
    const routes: Route[] = [
      { view: "inbox", params: {} },
      { view: "inbox", params: { item: "run-7" } },
      { view: "runs/step", params: { run: "r1", step: "2" } },
      { view: "inbox", params: { item: "" } },
      { view: "library", params: { query: "a&b=c?d e%f/ü 🌊" } },
    ];

    it.each(routes)("round-trips $view with $params", (route) => {
      const text = formatRoute(route);
      expect(parseRoute(text)).toEqual({ ok: true, value: route });
      expect(formatRoute(route)).toBe(text);
    });

    it("sorts the parameters by name and encodes their values", () => {
      expect(formatRoute({ view: "inbox", params: { item: "run 7", filter: "open" } })).toBe(
        "inbox?filter=open&item=run%207",
      );
    });

    it("reads parameters in any order, so formatting gives the canonical text", () => {
      const parsed = parseRoute("inbox?item=a&filter=open");
      expect(parsed.ok && formatRoute(parsed.value)).toBe("inbox?filter=open&item=a");
    });

    it("reads a trailing ? with nothing after it as no parameters", () => {
      expect(parseRoute("inbox?")).toEqual({ ok: true, value: { view: "inbox", params: {} } });
      expect(problemKind("?")).toBe("empty-view");
    });

    it.each([
      ["", "empty-view"],
      ["?item=a", "empty-view"],
      ["Inbox", "bad-view"],
      ["inbox/", "bad-view"],
      ["in box", "bad-view"],
      ["inbox??", "bad-param"],
      ["inbox?item", "bad-param"],
      ["inbox?item=a&&filter=b", "bad-param"],
      ["inbox?=a", "bad-param"],
      ["inbox?item=a&item=b", "duplicate-param"],
      ["inbox?item=%E0%A4%A", "bad-encoding"],
    ])("refuses %j as %s, without throwing", (text, kind) => {
      expect(problemKind(text)).toBe(kind);
    });

    it("answers a problem as plain data with a message", () => {
      const parsed = parseRoute("inbox?item=a&item=b");
      expect(parsed).toEqual({
        ok: false,
        error: {
          kind: "duplicate-param",
          message: 'The route "inbox?item=a&item=b" names the parameter "item" more than once.',
        },
      });
      expect(structuredClone(parsed)).toEqual(parsed);
    });
  });
});
