import { type NavigationView, parseRoute, type RouteTable } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { placeOfRoute } from "./location-route.ts";
import { TabNavigation } from "./tab-navigation.ts";
import { currentLocation, TabSet } from "./tab-set.ts";
import { type RouteSources, windowRoutes } from "./window-routes.ts";

/** Routes as a window with Inbox and Workflows places, workflow items and a Messenger page has them. */
function acmeRoutes(): RouteTable {
  const sources = {
    places: { list: () => [{ id: "home" }, { id: "inbox" }, { id: "workflows" }] },
    itemKinds: { list: () => [{ kind: "workflow" }, { kind: "Not A View" }] },
    rail: { pages: () => [{ id: "messenger" }] },
  } as unknown as RouteSources;
  return windowRoutes(sources);
}

function navigationOver(tabs: TabSet) {
  const changes: NavigationView[] = [];
  const navigation = new TabNavigation(tabs, acmeRoutes(), (error) => {
    throw error;
  });
  navigation.events.on("nav.changed", (view) => changes.push(view));
  return { navigation, changes };
}

verifies("shell.tab-navigation", () => {
  describe("TabNavigation", () => {
    it("goes back and forward in the active tab and says so", async () => {
      const tabs = new TabSet();
      tabs.openHere({ key: "workflows", title: "Workflows" });
      const { navigation, changes } = navigationOver(tabs);

      await navigation.commands.execute("nav.back");
      expect(currentLocation(tabs.active).key).toBe("home");
      expect(changes.at(-1)).toMatchObject({ route: { view: "home" }, canGoForward: true });

      await navigation.commands.execute("nav.forward");
      expect(currentLocation(tabs.active).title).toBe("Workflows");
      expect(changes).toHaveLength(2);
    });

    it("sends nothing when there is nowhere to go", async () => {
      const tabs = new TabSet();
      const { navigation, changes } = navigationOver(tabs);
      const before = tabs.state;
      await navigation.commands.execute("nav.back");
      expect(tabs.state).toBe(before);
      expect(changes).toEqual([]);
    });

    it("follows whichever tab is active", async () => {
      const tabs = new TabSet();
      tabs.openHere({ key: "workflows", title: "Workflows" });
      const second = tabs.newTab();
      tabs.openHere({ key: "inbox", title: "Inbox" });
      const { navigation } = navigationOver(tabs);
      await navigation.commands.execute("nav.back");
      expect(tabs.active.id).toBe(second.id);
      expect(currentLocation(tabs.active).key).toBe("home");
    });

    it("goes to a route of a registered view in the active tab", async () => {
      const tabs = new TabSet();
      const { navigation } = navigationOver(tabs);
      const reply = await navigation.commands.execute("nav.go", { route: "inbox" });
      expect(reply.ok).toBe(true);
      expect(currentLocation(tabs.active).key).toBe("inbox");
      const current = await navigation.commands.execute("nav.current");
      expect(current).toMatchObject({ route: { view: "inbox" }, canGoBack: true });
    });

    it("refuses a view no feature adds and leaves the tabs as they were", async () => {
      const tabs = new TabSet();
      const { navigation, changes } = navigationOver(tabs);
      const before = tabs.state;
      const reply = await navigation.commands.execute("nav.go", { route: "nowhere" });
      expect(reply).toMatchObject({ ok: false, error: { kind: "unknown-view" } });
      expect(tabs.state).toBe(before);
      expect(changes).toEqual([]);
    });

    it("drops the names of places the history no longer holds", async () => {
      const tabs = new TabSet();
      tabs.openHere({ key: "workflows", title: "Workflows" });
      tabs.back();
      const { navigation } = navigationOver(tabs);
      await navigation.commands.execute("nav.go", { route: "inbox" });
      expect([...tabs.active.names.keys()]).toEqual(["home"]);
    });
  });

  describe("windowRoutes", () => {
    it("has a view for each place, item kind and rail page, and for a freely named place", () => {
      const routes = acmeRoutes();
      for (const view of ["home", "inbox", "workflows", "workflow", "messenger", "place"]) {
        expect(routes.has(view)).toBe(true);
      }
      // A kind that isn't a view name goes whole to the free place's view instead.
      expect(routes.has("Not A View")).toBe(false);
    });
  });

  describe("placeOfRoute", () => {
    it("leaves out an asked count that isn't a whole number", () => {
      const parsed = parseRoute("run?path=local%2Fr1&step=s2&asked=x");
      if (!parsed.ok) throw new Error(parsed.error.message);
      expect(placeOfRoute(parsed.value)).toEqual({ key: "run/local/r1", step: "s2" });
    });
  });
});
