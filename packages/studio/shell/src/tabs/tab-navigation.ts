import {
  CommandBus,
  EventBus,
  type ListenerErrorHandler,
  type NavigationCommands,
  type NavigationEvents,
  type RouteTable,
  registerNavigationCommands,
} from "@halonicjs/app";
import type { TabSet } from "./tab-set.ts";

/**
 * The navigation commands of one workspace's window tabs (`shell.tab-routes`): `nav.go`,
 * `nav.back`, `nav.forward` and `nav.current` move the active tab through its history, and
 * `nav.changed` follows each move. The title bar's Back and Forward run them, so a renderer
 * without React, or a test, moves the tabs the same way.
 *
 * @example
 * const navigation = new TabNavigation(workspace.tabs, windowRoutes(shell.contributions), console.error);
 * await navigation.commands.execute("nav.back");
 */
export class TabNavigation {
  readonly commands = new CommandBus<NavigationCommands>();
  readonly events: EventBus<NavigationEvents>;

  constructor(tabs: TabSet, routes: RouteTable, onListenerError: ListenerErrorHandler) {
    this.events = new EventBus<NavigationEvents>(onListenerError, "navigation");
    // The active tab holds the history, so the commands follow whichever tab is active.
    registerNavigationCommands(this, routes, {
      read: () => tabs.active.navigation,
      write: (next) => tabs.navigate(next),
    });
  }
}
