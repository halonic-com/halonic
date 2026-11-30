import {
  currentRoute,
  type NavigationState,
  navigatedBack,
  navigatedForward,
  navigatedTo,
  navigationAt,
  navigationView,
  type Route,
} from "@halonicjs/app";
import { placeOfRoute, routeOfPlace } from "./location-route.ts";

/**
 * Where a tab is: Home, a place such as Agents, an item, the Search page. The shell compares
 * keys, so the same key is the same place ("one item, one tab").
 */
export interface TabLocation {
  /** Such as `home`, `agents` or `agent/acme/sorter`. */
  readonly key: string;
  /** The name on the tab, such as "Support reply". */
  readonly title: string;
  /** An item's kind as a screen reader reads it after the name, such as "workflow"; places have none. */
  readonly kind?: string;
  /**
   * The part of an item's page to open on, such as a run's step entry. It isn't part of the key:
   * the same item is the same place, whichever part it opens on.
   */
  readonly step?: string;
  /**
   * How many times the place was asked to open on a `step`, so a page that is open already can
   * tell it was asked again, also for the same step. `openHere` counts it up; a caller doesn't set
   * it. It isn't part of the key, and a tab that comes back (Ctrl Shift T) keeps its count, which
   * isn't a new request.
   */
  readonly asked?: number;
}

/** A place's name on a tab, kept apart from its route, which carries only the key and step. */
export interface PlaceName {
  readonly title: string;
  readonly kind?: string;
}

/**
 * One window tab with its own history, like a browser tab. The history is the app's plain-data
 * navigation over routes (`@halonicjs/app`), so Back and Forward work as they do in any renderer.
 */
export interface WindowTab {
  readonly id: string;
  /** Every place this tab has shown, as routes, oldest first, and where it is now. */
  readonly navigation: NavigationState;
  /** The names of the places in `navigation`, by key. */
  readonly names: ReadonlyMap<string, PlaceName>;
}

/** The tabs of one workspace, in strip order, and which one is active. */
export interface TabSetState {
  readonly tabs: readonly WindowTab[];
  readonly activeId: string;
  /** Whether the active tab has a place behind it, so the title bar can show Back as unavailable. */
  readonly canGoBack: boolean;
  /** Whether the active tab has a place ahead of it. */
  readonly canGoForward: boolean;
  /**
   * Whether the active tab was made active without taking the focus, as `openInNewTab` with
   * `activate` does, so the pages leave the focus where it is. Only the change that made it active
   * sets it; the next change clears it.
   */
  readonly keepsFocus?: boolean;
}

/** What `openInNewTab` did: the tab showing the place, and whether it is a new one. */
export interface OpenedTab {
  readonly tab: WindowTab;
  /** `false` when a tab already showed the place, so the strip can say it is already open. */
  readonly added: boolean;
}

/** What else `openInNewTab` can do. */
export interface OpenInNewTabOptions {
  /**
   * Make the tab that shows the place active, the new one or one that showed it already, without
   * taking the focus: the window's `showItem` shows an item next to what the user is doing.
   */
  readonly activate?: boolean;
}

/** The tabs and the active one; `TabSet` works out the rest of the state from them. */
type TabsAndActive = Pick<TabSetState, "tabs" | "activeId">;

/** Home, where a new tab starts and where the window goes when its last tab closes. */
export const homeLocation: TabLocation = { key: "home", title: "Home" };

/** How many closed tabs Ctrl Shift T can bring back; older ones are forgotten. */
export const reopenableTabs = 20;

/** Where a tab is now. */
export function currentLocation(tab: WindowTab): TabLocation {
  return locationOf(currentRoute(tab.navigation), tab.names);
}

/** Every place a tab has shown, oldest first. Never empty. */
export function tabHistory(tab: WindowTab): readonly TabLocation[] {
  return tab.navigation.entries.map((route) => locationOf(route, tab.names));
}

/**
 * The tabs of one workspace (design direction 2): each tab keeps its own Back and Forward, the
 * same place is never open in two tabs, and the window always has a tab. Screens read `state`
 * and subscribe; every change makes a new state, so React can compare by identity.
 */
export class TabSet {
  private current: TabSetState;
  private readonly closed: { tab: WindowTab; index: number }[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly renameListeners = new Set<(key: string, title: string) => void>();
  private nextId = 1;

  constructor() {
    const first = this.createTab(homeLocation);
    this.current = stateOf({ tabs: [first], activeId: first.id }, false);
  }

  /** The tabs now. */
  get state(): TabSetState {
    return this.current;
  }

  /** The active tab. */
  get active(): WindowTab {
    return this.tab(this.current.activeId) ?? (this.current.tabs[0] as WindowTab);
  }

  /** Calls `listener` after every change. Returns a function that stops it. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Calls `listener` after every rename, also of a place no open tab shows, so a list that keeps
   * places of its own, like the palette's recent places, can rename them too. Returns a function
   * that stops it.
   */
  subscribeToRenames(listener: (key: string, title: string) => void): () => void {
    this.renameListeners.add(listener);
    return () => this.renameListeners.delete(listener);
  }

  /**
   * Opens `location` in the active tab, after the place it shows, and drops that tab's Forward.
   * If the active tab shows it already, nothing changes; if another tab does, that tab becomes
   * active instead. A `step` on `location` moves the tab that shows it to that step and counts `asked` up, also when the tab is on that step already.
   */
  openHere(location: TabLocation): void {
    const tab = this.active;
    if (currentLocation(tab).key === location.key) {
      this.moveToStep(tab, location);
      return;
    }
    const open = this.tabShowing(location.key);
    if (open !== undefined) {
      this.moveToStep(open, location);
      this.activate(open.id);
      return;
    }
    this.replace(
      tab.id,
      withNames(tab, navigatedTo(tab.navigation, routeOfPlace(location)), location),
    );
  }

  /**
   * Opens `location` in a new tab right after the active one, which stays active (a Ctrl-click
   * or a middle-click). If a tab already shows it, nothing opens. Returns the tab showing it, and
   * whether it was added, so the strip can announce a place that is already open.
   *
   * With `activate`, the tab that shows the place, new or not, becomes active instead, and the
   * state says it `keepsFocus`.
   */
  openInNewTab(location: TabLocation, options: OpenInNewTabOptions = {}): OpenedTab {
    const open = this.tabShowing(location.key);
    if (open !== undefined) {
      if (options.activate === true && open.id !== this.current.activeId) {
        this.update({ ...this.current, activeId: open.id }, true);
      }
      return { tab: open, added: false };
    }
    const tab = this.createTab(location);
    const activeId = options.activate === true ? tab.id : this.current.activeId;
    this.insert(tab, this.indexOf(this.current.activeId) + 1, activeId, options.activate === true);
    return { tab, added: true };
  }

  /** Opens a new tab on Home at the end of the strip and makes it active (+ and Ctrl T). */
  newTab(): WindowTab {
    const tab = this.createTab(homeLocation);
    this.insert(tab, this.current.tabs.length, tab.id);
    return tab;
  }

  /** Makes a tab active. */
  activate(tabId: string): void {
    if (this.tab(tabId) !== undefined && tabId !== this.current.activeId) {
      this.update({ ...this.current, activeId: tabId });
    }
  }

  /** Activates the next tab (`1`) or the previous one (`-1`), wrapping round (Ctrl Tab). */
  cycle(step: 1 | -1): void {
    const count = this.current.tabs.length;
    const index = (this.indexOf(this.current.activeId) + step + count) % count;
    this.activate(this.tabAt(index).id);
  }

  /** Activates the tab at `index`, counted from 0 (Ctrl 1–8); `-1` is the last one (Ctrl 9). */
  activateAt(index: number): void {
    const tab = index === -1 ? this.tabAt(this.current.tabs.length - 1) : this.current.tabs[index];
    if (tab !== undefined) {
      this.activate(tab.id);
    }
  }

  /**
   * Closes a tab. If it was active, the tab to its right becomes active, else the one to its
   * left. Closing the last tab leaves a tab on Home, never an empty window.
   */
  close(tabId: string): void {
    const index = this.indexOf(tabId);
    const tab = this.current.tabs[index];
    if (tab === undefined) {
      return;
    }
    this.remember(tab, index);
    const tabs = this.current.tabs.filter((other) => other.id !== tabId);
    if (tabs.length === 0) {
      const home = this.createTab(homeLocation);
      this.update({ tabs: [home], activeId: home.id });
      return;
    }
    const activeId =
      tabId === this.current.activeId
        ? (tabs[Math.min(index, tabs.length - 1)] as WindowTab).id
        : this.current.activeId;
    this.update({ tabs, activeId });
  }

  /**
   * Closes every tab but `tabId`, which becomes active (the tab menu's Close other tabs). Ctrl
   * Shift T brings them back one by one, leftmost first, each in its old place.
   */
  closeOthers(tabId: string): void {
    if (this.tab(tabId) === undefined || this.current.tabs.length === 1) {
      return;
    }
    // From the right, so each one's index still holds when the ones left of it come back first.
    const others = this.current.tabs.map((tab, index) => ({ tab, index }));
    for (const { tab, index } of others.reverse()) {
      if (tab.id !== tabId) {
        this.remember(tab, index);
      }
    }
    this.update({ tabs: this.current.tabs.filter((tab) => tab.id === tabId), activeId: tabId });
  }

  /** Whether a closed tab can come back, so the tab menu can show Reopen closed tab as unusable. */
  get canReopenClosed(): boolean {
    return this.closed.length > 0;
  }

  /**
   * Brings back the last closed tab, with its history, in its old place, and makes it active
   * (Ctrl Shift T). If another tab shows its place by now, that tab becomes active instead.
   */
  reopenClosed(): void {
    const last = this.closed.pop();
    if (last === undefined) {
      return;
    }
    const open = this.tabShowing(currentLocation(last.tab).key);
    if (open !== undefined) {
      this.activate(open.id);
      return;
    }
    const tab = { ...last.tab, id: `tab-${this.nextId++}` };
    this.insert(tab, Math.min(last.index, this.current.tabs.length), tab.id);
  }

  /** Moves a tab to `index` in the strip (dragging, Ctrl Shift PageUp and PageDown). */
  move(tabId: string, index: number): void {
    const tab = this.tab(tabId);
    if (tab === undefined) {
      return;
    }
    const tabs = this.current.tabs.filter((other) => other.id !== tabId);
    const target = Math.max(0, Math.min(index, tabs.length));
    if (target === this.indexOf(tabId)) {
      return;
    }
    tabs.splice(target, 0, tab);
    this.update({ ...this.current, tabs });
  }

  /**
   * Goes one place back in the active tab's history, even when another tab shows that place too.
   * Returns `false` when there's nothing to go back to.
   */
  back(): boolean {
    return this.navigate(navigatedBack(this.active.navigation));
  }

  /**
   * Goes one place forward in the active tab's history, even when another tab shows that place
   * too. Returns `false` when there's nothing ahead.
   */
  forward(): boolean {
    return this.navigate(navigatedForward(this.active.navigation));
  }

  /**
   * Puts the active tab on `navigation`, a move through its history such as the navigation
   * commands work out (`nav.go`, `nav.back`, `nav.forward`). Returns `false` when it is the
   * history the tab has already, which the navigation functions give back when nothing moves.
   * Back doesn't skip places another tab shows (UX decision D1, HAL-3033): it always lands where
   * the user just was, even if that briefly shows a place in two tabs.
   */
  navigate(navigation: NavigationState): boolean {
    const tab = this.active;
    if (navigation === tab.navigation) {
      return false;
    }
    this.replace(tab.id, { ...tab, navigation, names: namesIn(tab.names, navigation) });
    return true;
  }

  /**
   * Gives a place a new title everywhere it appears, closed tabs included, so a renamed item's tab
   * follows at once and comes back with the new title.
   */
  rename(key: string, title: string): void {
    for (const entry of this.closed) {
      entry.tab = renamed(entry.tab, key, title);
    }
    const tabs = this.current.tabs.map((tab) => renamed(tab, key, title));
    if (tabs.some((tab, index) => tab !== this.current.tabs[index])) {
      this.update({ ...this.current, tabs });
    }
    for (const listener of this.renameListeners) {
      listener(key, title);
    }
  }

  /** Keeps a closed tab and its place for Ctrl Shift T, forgetting the oldest beyond the limit. */
  private remember(tab: WindowTab, index: number): void {
    this.closed.push({ tab, index });
    this.closed.splice(0, Math.max(0, this.closed.length - reopenableTabs));
  }

  private createTab(location: TabLocation): WindowTab {
    const navigation = navigationAt(routeOfPlace(location));
    return withNames(
      { id: `tab-${this.nextId++}`, navigation, names: new Map() },
      navigation,
      location,
    );
  }

  private insert(tab: WindowTab, index: number, activeId: string, keepsFocus = false): void {
    const tabs = [...this.current.tabs];
    tabs.splice(index, 0, tab);
    this.update({ tabs, activeId }, keepsFocus);
  }

  /** Points the tab's current place at the step `location` asks for and counts the ask, without a new history entry. */
  private moveToStep(tab: WindowTab, location: TabLocation): void {
    const { step } = location;
    if (step === undefined) {
      return;
    }
    const place = currentLocation(tab);
    const asked = { key: place.key, step, asked: (place.asked ?? 0) + 1 };
    const navigation = navigatedTo(tab.navigation, routeOfPlace(asked), { replace: true });
    this.replace(tab.id, { ...tab, navigation });
  }

  private replace(tabId: string, tab: WindowTab): void {
    const tabs = this.current.tabs.map((other) => (other.id === tabId ? tab : other));
    this.update({ ...this.current, tabs });
  }

  /**
   * The tab showing `key`, if any, preferring the active tab: since Back and Forward may show a
   * place in two tabs, opening it must not jump away from the tab the user is in. Home is the one
   * place several tabs may show at once (every new tab starts there), so it never counts as open.
   */
  private tabShowing(key: string): WindowTab | undefined {
    if (key === homeLocation.key) {
      return undefined;
    }
    const showing = (tab: WindowTab) => currentLocation(tab).key === key;
    return showing(this.active) ? this.active : this.current.tabs.find(showing);
  }

  private tab(tabId: string): WindowTab | undefined {
    return this.current.tabs.find((tab) => tab.id === tabId);
  }

  private tabAt(index: number): WindowTab {
    return this.current.tabs[index] as WindowTab;
  }

  private indexOf(tabId: string): number {
    return this.current.tabs.findIndex((tab) => tab.id === tabId);
  }

  /** Makes the new state; `keepsFocus` only for the change that activates a tab without focus. */
  private update(state: TabsAndActive, keepsFocus = false): void {
    this.current = stateOf(state, keepsFocus);
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** The full state for `tabs` with `activeId` active. */
function stateOf({ tabs, activeId }: TabsAndActive, keepsFocus: boolean): TabSetState {
  const active = tabs.find((tab) => tab.id === activeId) ?? (tabs[0] as WindowTab);
  const { canGoBack, canGoForward } = navigationView(active.navigation);
  return {
    tabs,
    activeId,
    canGoBack,
    canGoForward,
    ...(keepsFocus ? { keepsFocus } : {}),
  };
}

/** `tab` with `key` retitled; the same tab when the place isn't in its history. */
function renamed(tab: WindowTab, key: string, title: string): WindowTab {
  const name = tab.names.get(key);
  if (name === undefined || name.title === title) {
    return tab;
  }
  return { ...tab, names: new Map(tab.names).set(key, { ...name, title }) };
}

/** `tab` on `navigation`, naming `location` as it says. */
function withNames(tab: WindowTab, navigation: NavigationState, location: TabLocation): WindowTab {
  const names = new Map(namesIn(tab.names, navigation));
  names.set(location.key, {
    title: location.title,
    ...(location.kind === undefined ? {} : { kind: location.kind }),
  });
  return { ...tab, navigation, names };
}

/** The names of the places still in `navigation`, since its history drops its oldest routes. */
function namesIn(
  names: ReadonlyMap<string, PlaceName>,
  navigation: NavigationState,
): ReadonlyMap<string, PlaceName> {
  const keys = new Set(navigation.entries.map((route) => placeOfRoute(route).key));
  return new Map([...names].filter(([key]) => keys.has(key)));
}

/** The tab location a route in a tab's history stands for, named from `names`. */
function locationOf(route: Route, names: ReadonlyMap<string, PlaceName>): TabLocation {
  const place = placeOfRoute(route);
  const name = names.get(place.key);
  return {
    ...place,
    title: name?.title ?? place.key,
    ...(name?.kind === undefined ? {} : { kind: name.kind }),
  };
}
