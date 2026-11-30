import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import type { Route } from "./boundary-schema.ts";
import {
  currentRoute,
  maxNavigationEntries,
  navigatedBack,
  navigatedForward,
  navigatedTo,
  navigationAt,
  navigationView,
} from "./navigation.ts";

const inbox: Route = { view: "inbox", params: {} };
const item: Route = { view: "inbox", params: { item: "a" } };
const library: Route = { view: "library", params: {} };

verifies("app.navigation-routes", () => {
  describe("the navigation history", () => {
    it("goes to a route, back and forward again", () => {
      const there = navigatedTo(navigationAt(inbox), item);
      expect(navigationView(there)).toEqual({ route: item, canGoBack: true, canGoForward: false });
      const back = navigatedBack(there);
      expect(navigationView(back)).toEqual({ route: inbox, canGoBack: false, canGoForward: true });
      expect(currentRoute(navigatedForward(back))).toEqual(item);
    });

    it("drops the routes forward of the current one when going somewhere new", () => {
      const back = navigatedBack(navigatedTo(navigationAt(inbox), item));
      const state = navigatedTo(back, library);
      expect(state).toEqual({ entries: [inbox, library], position: 1 });
    });

    it("puts a replacing route in the current route's place", () => {
      const state = navigatedTo(navigationAt(inbox), item, { replace: true });
      expect(state).toEqual({ entries: [item], position: 0 });
    });

    it("keeps the routes forward of the current one when replacing it", () => {
      const back = navigatedBack(navigatedTo(navigationAt(inbox), library));
      const replaced = navigatedTo(back, item, { replace: true });
      expect(replaced).toEqual({ entries: [item, library], position: 0 });
      expect(navigationView(replaced).canGoForward).toBe(true);
      expect(currentRoute(navigatedForward(replaced))).toEqual(library);
    });

    it("changes nothing when going to the route already shown, or past either end", () => {
      const start = navigationAt(inbox);
      expect(navigatedTo(start, { view: "inbox", params: {} })).toBe(start);
      expect(navigatedBack(start)).toBe(start);
      expect(navigatedForward(start)).toBe(start);
    });

    it("never changes the history it gets", () => {
      const start = navigationAt(inbox);
      const frozen = Object.freeze({ ...start, entries: Object.freeze([...start.entries]) });
      expect(() => navigatedBack(navigatedTo(frozen, item))).not.toThrow();
      expect(frozen).toEqual({ entries: [inbox], position: 0 });
    });

    it(`keeps at most ${maxNavigationEntries} routes, dropping the oldest`, () => {
      let state = navigationAt({ view: "inbox", params: { item: "0" } });
      for (let index = 1; index <= maxNavigationEntries; index += 1) {
        state = navigatedTo(state, { view: "inbox", params: { item: String(index) } });
      }
      expect(state.entries).toHaveLength(maxNavigationEntries);
      expect(state.entries[0]).toEqual({ view: "inbox", params: { item: "1" } });
      expect(currentRoute(state)).toEqual({
        view: "inbox",
        params: { item: String(maxNavigationEntries) },
      });
      expect(state.position).toBe(maxNavigationEntries - 1);
    });

    it("is plain data", () => {
      const state = navigatedTo(navigationAt(inbox), item);
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    });
  });
});
