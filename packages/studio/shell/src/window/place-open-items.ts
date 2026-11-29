import { useCallback, useSyncExternalStore } from "react";
import type { ItemRef } from "../points/item-kinds.ts";
import { currentLocation, type TabSet } from "../tabs/tab-set.ts";

/**
 * The tab id the phone's pages use: the phone shows one page at a time, outside the tabs, so it
 * keeps one open item per place, which no tab's closing drops.
 */
export const phonePagesTab = "phone";

/** The item a tab's place page shows inside it, with the key of the location that page draws. */
export interface PageItem {
  /** The key of the location whose page set it, such as `runs`. */
  readonly locationKey: string;
  readonly item: ItemRef;
}

/**
 * Which item is open in each tab's place, or in the page of an item whose kind has a list column
 * (`shell.rail-frame`), so the list column in the window and the page agree. It's kept per tab
 * under the place's id or the item's location key: two tabs on one place each keep their own,
 * and a tab's are dropped when the tab closes.
 *
 * Next to it, the item a place's page names as the one it shows (`shell.page-item`), such as the
 * run the Runs page has open, which `activeItem` gives. Unlike the open item, it is dropped once
 * the tab shows another location, even if the page never cleared it, so Back to the place doesn't
 * bring it back. Neither is part of a tab's history.
 */
export class PlaceOpenItems {
  private readonly open = new Map<string, string>();
  private readonly pageItems = new Map<string, PageItem>();
  private readonly listeners = new Set<() => void>();
  private readonly tabs: TabSet;

  constructor(tabs: TabSet) {
    this.tabs = tabs;
    tabs.subscribe(() => this.dropLeft());
  }

  /** The item open in `tabId` under `pageKey`, a place's id or an item's location key; `undefined` for none. */
  get(tabId: string, pageKey: string): string | undefined {
    return this.open.get(keyOf(tabId, pageKey));
  }

  /** Opens `itemId` in `tabId` under `pageKey`, or closes what's open with `undefined`. */
  set(tabId: string, pageKey: string, itemId: string | undefined): void {
    const key = keyOf(tabId, pageKey);
    if (this.open.get(key) === itemId) return;
    if (itemId === undefined) this.open.delete(key);
    else this.open.set(key, itemId);
    this.notify();
  }

  /** The item the page of `tabId` set while it draws `locationKey`, if any. */
  pageItemOf(tabId: string, locationKey: string): ItemRef | undefined {
    for (const [key, kept] of this.pageItems) {
      if (tabOfKey(key) === tabId && kept.locationKey === locationKey) return kept.item;
    }
    return undefined;
  }

  /**
   * Sets, or with `null` clears, the item the page of `placeId` in `tabId`, drawing `locationKey`,
   * names as the one it shows.
   */
  setPageItem(tabId: string, placeId: string, locationKey: string, item: ItemRef | null): void {
    const key = keyOf(tabId, placeId);
    const kept = this.pageItems.get(key);
    if (item === null) {
      // A page that left its location clears late: keep what the location it moved to set.
      if (kept === undefined || kept.locationKey !== locationKey) return;
      this.pageItems.delete(key);
    } else {
      this.pageItems.set(key, { locationKey, item });
    }
    this.notify();
  }

  /** Calls `listener` whenever an open item or a page item changes. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Drops the open items of closed tabs, and the page items of tabs that closed or moved on. */
  private dropLeft(): void {
    const shown = new Map(this.tabs.state.tabs.map((tab) => [tab.id, currentLocation(tab).key]));
    const before = this.open.size + this.pageItems.size;
    for (const key of this.open.keys()) {
      const tabId = tabOfKey(key);
      if (tabId !== phonePagesTab && !shown.has(tabId)) this.open.delete(key);
    }
    for (const [key, kept] of this.pageItems) {
      if (shown.get(tabOfKey(key)) !== kept.locationKey) this.pageItems.delete(key);
    }
    if (this.open.size + this.pageItems.size !== before) this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

/** The window's open items: one store for each tab set, made the first time it's asked for. */
const storeOfTabs = new WeakMap<TabSet, PlaceOpenItems>();

/** The open items of the window whose tabs are `tabs`. */
export function placeOpenItemsOf(tabs: TabSet): PlaceOpenItems {
  const known = storeOfTabs.get(tabs);
  if (known !== undefined) return known;
  const store = new PlaceOpenItems(tabs);
  storeOfTabs.set(tabs, store);
  return store;
}

/**
 * The open item in one tab under `pageKey`, a place's id or an item's location key, and its
 * setter, following every change.
 */
export function usePlaceOpenItem(
  tabs: TabSet,
  tabId: string,
  pageKey: string,
): { readonly open: string | undefined; readonly setOpen: (id: string | undefined) => void } {
  const store = placeOpenItemsOf(tabs);
  const open = useSyncExternalStore(
    useCallback((listener) => store.subscribe(listener), [store]),
    () => store.get(tabId, pageKey),
  );
  const setOpen = useCallback(
    (id: string | undefined) => store.set(tabId, pageKey, id),
    [store, tabId, pageKey],
  );
  return { open, setOpen };
}

// A tab id never holds a line break, so the key splits back into the tab and the page.
function keyOf(tabId: string, pageKey: string): string {
  return `${tabId}\n${pageKey}`;
}

function tabOfKey(key: string): string {
  return key.slice(0, key.indexOf("\n"));
}
