import type { NavigationView, Route } from "./boundary-schema.ts";
import { formatRoute } from "./route.ts";

/**
 * One window's or tab's history, as plain data: its routes, oldest first,
 * and which one it shows. Each window or tab holds its own; the functions
 * below return a new state and never change the one they get.
 */
export interface NavigationState {
  readonly entries: readonly Route[];
  readonly position: number;
}

/**
 * The most routes one history keeps. Going somewhere new past it drops the
 * oldest, so a long session can't grow a tab's memory without end.
 */
export const maxNavigationEntries = 100;

/** A history holding only `route`. */
export function navigationAt(route: Route): NavigationState {
  return { entries: [route], position: 0 };
}

/** The route the history shows. */
export function currentRoute(state: NavigationState): Route {
  const route = state.entries[state.position];
  if (route === undefined) {
    // Only a state not made by these functions can get here.
    throw new RangeError(
      `The navigation position ${state.position} is outside its ${state.entries.length} entries.`,
    );
  }
  return route;
}

/** The current route and whether back and forward go anywhere, as `nav.changed` sends it. */
export function navigationView(state: NavigationState): NavigationView {
  return {
    route: currentRoute(state),
    canGoBack: state.position > 0,
    canGoForward: state.position < state.entries.length - 1,
  };
}

/**
 * The history after going to `route`. It drops the routes forward of the
 * current one, as a browser does. With `replace`, `route` takes the current
 * route's place and the routes forward of it stay, as `history.replaceState`
 * does, so opening an item after going back keeps Forward. Going to the
 * route already shown changes nothing.
 *
 * @example
 * const state = navigatedTo(navigationAt(inbox), item);
 * navigatedBack(state); // shows inbox, can go forward to item
 */
export function navigatedTo(
  state: NavigationState,
  route: Route,
  options: { readonly replace?: boolean } = {},
): NavigationState {
  if (formatRoute(route) === formatRoute(currentRoute(state))) {
    return state;
  }
  if (options.replace === true) {
    const entries = state.entries.map((entry, index) => (index === state.position ? route : entry));
    return { entries, position: state.position };
  }
  const kept = state.entries.slice(0, state.position + 1);
  const entries = [...kept, route].slice(-maxNavigationEntries);
  return { entries, position: entries.length - 1 };
}

/** The history one step back, or the same history when there is nothing behind. */
export function navigatedBack(state: NavigationState): NavigationState {
  return state.position > 0 ? { ...state, position: state.position - 1 } : state;
}

/** The history one step forward, or the same history when there is nothing ahead. */
export function navigatedForward(state: NavigationState): NavigationState {
  return state.position < state.entries.length - 1
    ? { ...state, position: state.position + 1 }
    : state;
}
