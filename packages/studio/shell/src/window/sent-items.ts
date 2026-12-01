import { useEffect, useRef } from "react";
import { isSidebarPlace, placeNames } from "../points/frame.ts";
import type { Shell } from "../shell.ts";
import { homeLocation, type TabLocation } from "../tabs/tab-set.ts";
import { itemOfLocationKey } from "./item-view.tsx";
import { itemLocationOf, type WindowItems } from "./show-item.ts";

/**
 * What a sub-app's own window sends Studio's window (`shell.rail-entry-window`, rail flows line
 * 41): the page of another sub-app it was asked to open, by its tab key, such as
 * `agent/acme/sorter`. The desktop app hears them from the shell (`open_in_main_window`), the one
 * that opened Studio's window too.
 */
export interface SentItems {
  /** Calls `listener` with every page sent from now on. Returns a function that stops the calls. */
  subscribe(listener: (key: string) => void): () => void;
}

/**
 * Opens each page an app window sends in Studio's active tab (`shell.rail-entry-window`). A key
 * the window can't name, as of a kind no feature added, says so in the console and opens nothing.
 */
export function useSentItems(
  sentItems: SentItems | undefined,
  open: (location: TabLocation) => void,
  shell: Shell,
  items: WindowItems,
): void {
  // Read when a page comes, so the listener stays while the window draws again.
  const latest = useRef({ open, shell, items });
  latest.current = { open, shell, items };
  useEffect(() => {
    if (sentItems === undefined) return undefined;
    return sentItems.subscribe((key) => {
      const { open: openHere, shell: current, items: windowItems } = latest.current;
      const location = sentLocationOf(key, current, windowItems);
      if (location === undefined) {
        console.error(`Halonic's window can't open "${key}", which another window sent it.`);
        return;
      }
      openHere(location);
    });
  }, [sentItems]);
}

/**
 * The tab a sent key opens: an item, named as its kind names it; the page a rail entry brings; a
 * sidebar place; or Home. `undefined` for any other key.
 */
export function sentLocationOf(
  key: string,
  shell: Shell,
  items: WindowItems,
): TabLocation | undefined {
  if (key === homeLocation.key) return homeLocation;
  const page = shell.contributions.rail.page(key);
  if (page !== undefined) return { key, title: page.title };
  if (isSidebarPlace(key)) return { key, title: placeNames[key].label };
  const item = itemOfLocationKey(key);
  if (item === undefined || items.kinds.get(item.kind) === undefined) return undefined;
  return itemLocationOf(item, items);
}
