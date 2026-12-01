import { ContextMenu, type ContextMenuTarget, type MenuEntry } from "@halonicjs/studio-kit";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useState } from "react";
import type { RailEntry } from "../points/rail.ts";
import { type AppWindowId, appWindowIdOf, type OpenAppWindow } from "../window/app-windows.ts";

/** What the rail entry menu says (HAL-20673 rail flows, line 37). */
export const railEntryMenuWords = {
  openInNewWindow: "Open in new window",
} as const;

/** The entry a rail entry menu is open for, its button and, after a right-click, the pointer. */
interface RailEntryMenuTarget extends ContextMenuTarget {
  readonly entry: RailEntry;
}

/** What one rail entry's item listens with, to open its menu. */
export interface RailEntryMenuOpeners {
  readonly onContextMenu?: (event: MouseEvent<HTMLElement>) => void;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}

/** The rail entry menu's state: the openers for each entry, and the menu to draw once. */
export interface RailEntryMenu {
  /** The listeners for `entry`'s item; none for an entry with no window of its own. */
  openersFor(entry: RailEntry): RailEntryMenuOpeners;
  /** The menu, closed while no entry's is open. */
  readonly menu: ReactNode;
}

/**
 * The rail entry menu (`shell.rail-entry-window`, rail flows line 37): a right-click on an entry
 * opens it at the pointer, Shift F10 or the Menu key below the entry, with one item, **Open in new
 * window**, which opens the entry's sub-app in a window of its own. Only where the host can open
 * one (`openAppWindow`, the desktop app) and only for an entry whose window it can offer:
 * Messenger and Inbox for now (`appWindowIdOf`).
 */
export function useRailEntryMenu(openAppWindow: OpenAppWindow | undefined): RailEntryMenu {
  // The entry the menu was last opened for: the closed menu, which stays drawn so its press tracker
  // sees the next right-click's press (HAL-22697), keeps that entry's label and item.
  const [last, setLast] = useState<RailEntryMenuTarget | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const openFor = (target: RailEntryMenuTarget) => {
    setLast(target);
    setOpen(true);
  };
  const openersFor = (entry: RailEntry): RailEntryMenuOpeners => {
    if (openAppWindow === undefined || appWindowIdOf(entry.id) === undefined) return {};
    return {
      onContextMenu: (event) => {
        event.preventDefault();
        // The Menu key may send a `contextmenu` of its own after its keydown opened the menu.
        if (open && last?.entry.id === entry.id && last.at === undefined) return;
        const element = buttonIn(event.currentTarget);
        openFor({ entry, element, at: { x: event.clientX, y: event.clientY } });
      },
      onKeyDown: (event) => {
        if (!opensMenu(event)) return;
        event.preventDefault();
        openFor({ entry, element: buttonIn(event.currentTarget), anchor: event.currentTarget });
      },
    };
  };
  // Drawn wherever an entry can have a menu: a menu drawn only while open would miss the press.
  if (openAppWindow === undefined) return { openersFor, menu: null };
  const id = last === undefined ? undefined : appWindowIdOf(last.entry.id);
  const menu = (
    <ContextMenu
      label={last?.entry.label ?? ""}
      entries={id === undefined ? [] : [openItem(id, openAppWindow)]}
      target={open ? last : undefined}
      onClose={() => setOpen(false)}
    />
  );
  return { openersFor, menu };
}

/** The menu's one item. */
function openItem(id: AppWindowId, openAppWindow: OpenAppWindow): MenuEntry {
  return {
    id: "open-in-new-window",
    label: railEntryMenuWords.openInNewWindow,
    onSelect: () => openAppWindow(id),
  };
}

/** Shift F10 or the Menu key, alone. */
function opensMenu(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  if (event.key === "F10") return event.shiftKey;
  return event.key === "ContextMenu" && !event.shiftKey;
}

/** The entry's button, which the focus goes back to; the item itself if it has none. */
function buttonIn(item: HTMLElement): HTMLElement {
  return item.querySelector<HTMLElement>("button, a") ?? item;
}
