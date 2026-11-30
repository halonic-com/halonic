import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { RouteTable, RouteTableError } from "./route-table.ts";

verifies("app.navigation-routes", () => {
  describe("the route table", () => {
    it("accepts a route to a registered view with its listed parameters", () => {
      const routes = new RouteTable();
      routes.add({ view: "inbox", params: ["item"] });
      expect(routes.has("inbox")).toBe(true);
      expect(routes.problemWith({ view: "inbox", params: { item: "a" } })).toBeUndefined();
    });

    it("refuses a view registered twice", () => {
      const routes = new RouteTable();
      routes.add({ view: "inbox", params: [] });
      expect(() => routes.add({ view: "inbox", params: ["item"] })).toThrow(RouteTableError);
    });

    it("refuses a name that isn't a view or parameter name", () => {
      const routes = new RouteTable();
      expect(() => routes.add({ view: "In box", params: [] })).toThrow(RouteTableError);
      expect(() => routes.add({ view: "inbox", params: ["item id"] })).toThrow(RouteTableError);
      expect(routes.has("inbox")).toBe(false);
    });

    it("names an unregistered view or an unlisted parameter as a problem", () => {
      const routes = new RouteTable();
      routes.add({ view: "inbox", params: ["item"] });
      expect(routes.problemWith({ view: "settings", params: {} })?.kind).toBe("unknown-view");
      expect(routes.problemWith({ view: "inbox", params: { step: "1" } })?.kind).toBe(
        "unknown-param",
      );
    });

    it("removes a view with the function add returned, leaving a later registration alone", () => {
      const routes = new RouteTable();
      const removeFirst = routes.add({ view: "inbox", params: [] });
      removeFirst();
      expect(routes.has("inbox")).toBe(false);
      routes.add({ view: "inbox", params: [] });
      removeFirst();
      expect(routes.has("inbox")).toBe(true);
    });

    it("keeps its own copy of the parameter names", () => {
      const routes = new RouteTable();
      const params = ["item"];
      routes.add({ view: "inbox", params });
      params.push("step");
      expect(routes.problemWith({ view: "inbox", params: { step: "1" } })?.kind).toBe(
        "unknown-param",
      );
    });
  });
});
