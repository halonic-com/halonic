import { err, ok, type Result } from "@halonicjs/std";
import type { NavigationView } from "./boundary-schema.ts";
import type { CommandBus, CommandMap, CommandSpec } from "./command-bus.ts";
import type { EventBus, EventMap } from "./event-bus.ts";
import {
  type NavigationState,
  navigatedBack,
  navigatedForward,
  navigatedTo,
  navigationView,
} from "./navigation.ts";
import { parseRoute, type RouteProblem } from "./route.ts";
import type { RouteTable } from "./route-table.ts";

/** What `nav.go` takes: the route in its text form, and whether it replaces the current one. */
export interface NavigationGo {
  readonly route: string;
  readonly replace?: boolean;
}

/** The navigation commands, by name. */
export interface NavigationCommands {
  /** Goes to a route; a route that doesn't parse or names no registered view is refused, unchanged. */
  "nav.go": CommandSpec<NavigationGo, Result<NavigationView, RouteProblem>>;
  /** Goes one step back; with nothing behind, answers the current route. */
  "nav.back": CommandSpec<void, NavigationView>;
  /** Goes one step forward; with nothing ahead, answers the current route. */
  "nav.forward": CommandSpec<void, NavigationView>;
  /** The current route and whether back and forward go anywhere. */
  "nav.current": CommandSpec<void, NavigationView>;
}

/** The navigation events, by name. */
export interface NavigationEvents {
  /** The route shown changed: by `nav.go`, `nav.back` or `nav.forward`. */
  "nav.changed": NavigationView;
}

declare module "./workspace-scope.ts" {
  interface AppCommands extends NavigationCommands {}
  interface AppEvents extends NavigationEvents {}
}

/**
 * Where the history the commands move lives, such as the active tab's state.
 * The host keeps it, one per window or tab, so the kernel holds none.
 */
export interface NavigationHolder {
  read(): NavigationState;
  write(next: NavigationState): void;
}

/** The buses the navigation commands run on, such as a workspace scope's. */
export interface NavigationBuses<
  Commands extends CommandMap<Commands> & NavigationCommands,
  Events extends EventMap<Events> & NavigationEvents,
> {
  readonly commands: CommandBus<Commands>;
  readonly events: EventBus<Events>;
}

/**
 * Registers `nav.go`, `nav.back`, `nav.forward` and `nav.current`. Each
 * move writes the new history to `holder` and sends `nav.changed`; a move
 * that changes nothing sends nothing.
 *
 * @returns a function that removes the handlers again
 * @throws CommandError when a navigation command already has a handler on this bus
 *
 * @example
 * const unregister = registerNavigationCommands(scope, routes, activeTab);
 * await scope.commands.call({ id: "1", command: "nav.go", args: { route: "inbox?item=a" } });
 */
export function registerNavigationCommands<
  Commands extends CommandMap<Commands> & NavigationCommands,
  Events extends EventMap<Events> & NavigationEvents,
>(
  buses: NavigationBuses<Commands, Events>,
  routes: RouteTable,
  holder: NavigationHolder,
): () => void {
  const { commands, events } = buses;
  // The step functions return the very state they got when nothing moves, so no event then.
  const move = (step: (state: NavigationState) => NavigationState): NavigationView => {
    const before = holder.read();
    const next = step(before);
    if (next !== before) {
      holder.write(next);
      events.emit("nav.changed", navigationView(next) as Events["nav.changed"]);
    }
    return navigationView(next);
  };
  const go = (input: unknown): Result<NavigationView, RouteProblem> => {
    const request = goRequestOf(input);
    if (!request.ok) return request;
    const parsed = parseRoute(request.value.route);
    if (!parsed.ok) return parsed;
    const problem = routes.problemWith(parsed.value);
    if (problem !== undefined) return err(problem);
    return ok(move((state) => navigatedTo(state, parsed.value, request.value)));
  };
  const handlers: (() => () => void)[] = [
    () => commands.register("nav.go", go),
    () => commands.register("nav.back", () => move(navigatedBack)),
    () => commands.register("nav.forward", () => move(navigatedForward)),
    () => commands.register("nav.current", () => navigationView(holder.read())),
  ];
  const unregister: (() => void)[] = [];
  const unregisterAll = () => {
    for (const each of unregister) each();
  };
  try {
    for (const register of handlers) unregister.push(register());
  } catch (error) {
    // One of them already had a handler: leave the bus as it was.
    unregisterAll();
    throw error;
  }
  return unregisterAll;
}

/** `nav.go`'s arguments checked, since a client across the boundary may send anything. */
function goRequestOf(input: unknown): Result<NavigationGo, RouteProblem> {
  const refused = err<RouteProblem>({
    kind: "bad-request",
    message: "nav.go takes { route: string, replace?: boolean }.",
  });
  if (typeof input !== "object" || input === null) return refused;
  const { route, replace } = input as Record<string, unknown>;
  if (typeof route !== "string") return refused;
  if (replace !== undefined && typeof replace !== "boolean") return refused;
  return ok(replace === undefined ? { route } : { route, replace });
}
