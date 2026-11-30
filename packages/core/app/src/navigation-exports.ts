// The navigation part of the public API of @halonicjs/app, re-exported by
// `index.ts` to keep that file under the size limit.
export {
  type NavigationView,
  paramNamePattern,
  type Route,
  viewPattern,
} from "./boundary-schema.ts";
export {
  currentRoute,
  maxNavigationEntries,
  type NavigationState,
  navigatedBack,
  navigatedForward,
  navigatedTo,
  navigationAt,
  navigationView,
} from "./navigation.ts";
export {
  type NavigationBuses,
  type NavigationCommands,
  type NavigationEvents,
  type NavigationGo,
  type NavigationHolder,
  registerNavigationCommands,
} from "./navigation-commands.ts";
export { formatRoute, parseRoute, type RouteProblem } from "./route.ts";
export { RouteTable, RouteTableError, type RouteView } from "./route-table.ts";
