import { formatRoute, maxNavigationEntries, parseRoute } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { freePlaceView, type PlaceAt, placeOfRoute, routeOfPlace } from "./location-route.ts";
import { currentLocation, homeLocation, TabSet, tabHistory } from "./tab-set.ts";

verifies("shell.tab-routes", () => {
  it("makes an item's key a view and a path", () => {
    expect(routeOfPlace({ key: "agent/acme/sorter" })).toEqual({
      view: "agent",
      params: { path: "acme/sorter" },
    });
    expect(routeOfPlace({ key: "agents" })).toEqual({ view: "agents", params: {} });
  });

  it("carries a step and its count as parameters", () => {
    expect(routeOfPlace({ key: "run/local/r1", step: "s2", asked: 1 })).toEqual({
      view: "run",
      params: { path: "local/r1", step: "s2", asked: "1" },
    });
  });

  it("keeps a key that doesn't start with a view name whole", () => {
    expect(routeOfPlace({ key: "Plugin:Weather" })).toEqual({
      view: freePlaceView,
      params: { key: "Plugin:Weather" },
    });
  });

  it("turns every place into a route that parses and back, unchanged", () => {
    const places: PlaceAt[] = [
      { key: homeLocation.key },
      { key: "agent/acme/sorter" },
      { key: "workspace/local/settings" },
      { key: "run/local/r1", step: "s2", asked: 3 },
      { key: "agent/" },
      { key: "Plugin:Weather" },
      { key: "place" },
      { key: "place/acme" },
      { key: "assistant/authoring-skill?x=1&y" },
    ];
    for (const place of places) {
      const parsed = parseRoute(formatRoute(routeOfPlace(place)));
      expect(parsed.ok && placeOfRoute(parsed.value)).toEqual(place);
    }
  });

  it("keeps a tab's newest places past the cap and drops the oldest", () => {
    const tabs = new TabSet();
    for (let index = 1; index <= maxNavigationEntries; index++) {
      tabs.openHere({ key: `agent/acme/a${index}`, title: `Agent ${index}` });
    }
    const history = tabHistory(tabs.active);
    expect(history).toHaveLength(maxNavigationEntries);
    expect(history[0]).toEqual({ key: "agent/acme/a1", title: "Agent 1" });
    expect(history.at(-1)).toEqual(currentLocation(tabs.active));
    expect(history.some((place) => place.key === homeLocation.key)).toBe(false);
    // The dropped place's name goes too, so the names can't outgrow the history.
    expect(tabs.active.names.has(homeLocation.key)).toBe(false);
  });
});
