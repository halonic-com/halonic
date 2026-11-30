import { type Route, viewPattern } from "@halonicjs/app";

/**
 * The view of a place whose key doesn't start with a view name, such as one a plugin names
 * freely; its whole key goes in the `key` parameter, so no place is left without a route.
 */
export const freePlaceView = "place";

/** A place's key and the part of its page it opens on, as a tab's history keeps them. */
export interface PlaceAt {
  /** Such as `home`, `agents` or `agent/acme/sorter`. */
  readonly key: string;
  /** The part of an item's page, such as a run's step entry. */
  readonly step?: string;
  /** How many times the place was asked to open on `step`. */
  readonly asked?: number;
}

/**
 * The route of a place: its key's first segment is the view, the rest goes in `path`, and `step`
 * and `asked` are parameters. `agent/acme/sorter` becomes `agent?path=acme%2Fsorter`.
 *
 * @example
 * routeOfPlace({ key: "run/local/r1", step: "s2" }); // { view: "run", params: { path: "local/r1", step: "s2" } }
 */
export function routeOfPlace(place: PlaceAt): Route {
  const params = {
    ...keyParams(place.key),
    ...(place.step === undefined ? {} : { step: place.step }),
    ...(place.asked === undefined ? {} : { asked: String(place.asked) }),
  };
  return { view: viewOfKey(place.key), params };
}

/** The place a route made by {@link routeOfPlace} stands for, so the two round-trip. */
export function placeOfRoute(route: Route): PlaceAt {
  const { path, key, step, asked } = route.params;
  const placeKey = keyOfRoute(route.view, path, key);
  return {
    key: placeKey,
    ...(step === undefined ? {} : { step }),
    ...(asked === undefined ? {} : { asked: Number(asked) }),
  };
}

function viewOfKey(key: string): string {
  const head = headOf(key);
  return viewPattern.test(head) ? head : freePlaceView;
}

function keyParams(key: string): Readonly<Record<string, string>> {
  if (!viewPattern.test(headOf(key))) return { key };
  const slash = key.indexOf("/");
  return slash === -1 ? {} : { path: key.slice(slash + 1) };
}

function keyOfRoute(view: string, path: string | undefined, key: string | undefined): string {
  if (view === freePlaceView && key !== undefined) return key;
  return path === undefined ? view : `${view}/${path}`;
}

function headOf(key: string): string {
  const slash = key.indexOf("/");
  return slash === -1 ? key : key.slice(0, slash);
}
