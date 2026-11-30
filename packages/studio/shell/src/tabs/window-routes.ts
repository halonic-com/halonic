import { RouteTable, viewPattern } from "@halonicjs/app";
import type { FrameContributions } from "../points/frame-points.ts";
import type { LayoutContributions } from "../points/layout-points.ts";
import { freePlaceView } from "./location-route.ts";

/** What the window's routes are made of: the places, item kinds and rail pages features added. */
export type RouteSources = Pick<FrameContributions, "places" | "rail"> &
  Pick<LayoutContributions, "itemKinds">;

/** The parameters a place's route carries, as `routeOfPlace` writes them. */
const placeParams = ["path", "step", "asked"];

/**
 * The views a window tab can show, one per place, item kind and rail page that features add in
 * their `feature.ts`, plus the view of a freely named place. `nav.go` refuses a route to any other
 * view (`shell.tab-routes`).
 *
 * @example
 * const routes = windowRoutes(shell.contributions);
 * routes.has("inbox"); // true
 */
export function windowRoutes(sources: RouteSources): RouteTable {
  const routes = new RouteTable();
  routes.add({ view: freePlaceView, params: ["key", "step", "asked"] });
  const views = [
    ...sources.places.list().map((place) => place.id),
    ...sources.itemKinds.list().map((kind) => kind.kind),
    ...sources.rail.pages().map((page) => page.id),
  ];
  for (const view of views) {
    // A name that isn't a view name already goes to the free place's view, whole.
    if (viewPattern.test(view) && !routes.has(view)) {
      routes.add({ view, params: placeParams });
    }
  }
  return routes;
}
