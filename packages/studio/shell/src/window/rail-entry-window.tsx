import { framedPanelClass, useNarrow, usePresentation } from "@halonicjs/studio-kit";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useStudioHost } from "../engine/studio-host-context.ts";
import { isSidebarPlace, placeNames } from "../points/frame.ts";
import type { ItemRef, OpenItemOptions } from "../points/item-kinds.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailEntry } from "../points/rail.ts";
import { selectedRailEntry } from "../rail/rail-selection.ts";
import type { Shell } from "../shell.ts";
import { columnWidthFor } from "../sidebar/sidebar-width.ts";
import { currentLocation, homeLocation, type TabLocation } from "../tabs/tab-set.ts";
import type { WorkspaceContext } from "../workspace-context.ts";
import { edgeToEdgeOf, OwnWindowContext } from "./own-window.ts";
import { frameListAt, PlaceListColumn } from "./place-list-column.tsx";
import { itemLocationOf } from "./show-item.ts";
import { StudioPage } from "./studio-page.tsx";
import type { StudioWorkspace } from "./studio-workspace.ts";
import { useWindowWidth } from "./title-bar-start.tsx";

/** Props for {@link RailEntryWindow}. */
export interface RailEntryWindowProps {
  readonly shell: Shell;
  /** The rail entry the window is, as `appWindowFor` found it. */
  readonly entry: Registered<RailEntry>;
  /** The open workspace, whose tabs hold the window's one page. */
  readonly workspace: StudioWorkspace;
  /** The window's context for a feature, before the window adds how pages open. */
  readonly contextFor: (featureId: string) => WorkspaceContext;
  /**
   * Opens another sub-app's page in Studio's window, by its tab key (`open_in_main_window`). Left
   * out, such a page opens nowhere.
   */
  readonly openInMainWindow?: ((key: string) => void) | undefined;
}

/**
 * A rail entry's own window (`shell.rail-entry-window`, rail flows lines 37 to 42): the entry's
 * page and, from 900px, its own list beside it, as Studio's window draws them, but without the
 * rail, tabs or status bar. The shell builds it from the entry itself, so no feature adds a view
 * for it. The window shows the entry whether or not its rule holds for the folder: the page then
 * shows the sub-app's own empty state. A page of the entry's own, such as a run, opens here; one
 * of another sub-app opens in Studio's window, which comes forward.
 */
export function RailEntryWindow(props: RailEntryWindowProps) {
  const { shell, entry, workspace, openInMainWindow } = props;
  const { tabs } = workspace;
  const { contributions } = shell;
  const placeOfKind = useCallback(
    (kind: string) => contributions.itemKinds.get(kind)?.place,
    [contributions],
  );
  // The window's one tab starts on the entry's page before its first draw, once; nothing listens
  // to the tabs yet, and a second call, as strict mode makes, finds the page already open.
  useState(() => tabs.openHere(entryLocation(entry)));
  const subscribe = useCallback((listener: () => void) => tabs.subscribe(listener), [tabs]);
  useSyncExternalStore(subscribe, () => tabs.state);
  const location = currentLocation(tabs.active);
  const openTo = useCallback(
    (to: TabLocation) => {
      if (selectedRailEntry([entry], to, placeOfKind) === entry.id) tabs.openHere(to);
      else openInMainWindow?.(to.key);
    },
    [entry, tabs, placeOfKind, openInMainWindow],
  );
  const contextFor = useEntryContext(props, openTo);
  const presentation = usePresentation();
  const wide = presentation === "desktop" && !useNarrow();
  // The list is as wide as Studio's window's list column at the same window width, with no edge.
  const listWidth = columnWidthFor(useWindowWidth());
  const places = useMemo(() => contributions.places.list(), [contributions]);
  const list = wide
    ? frameListAt(places, contributions.itemKinds, contributions.rail.page, location.key)
    : undefined;
  const page = (
    <StudioPage
      location={location}
      shell={shell}
      tabs={tabs}
      tabId={tabs.active.id}
      announcer={shell.announcer}
      contextFor={contextFor}
    />
  );
  // On the served page at phone width the window has no frame, so the page runs edge to edge
  // (`shell.phone-shortcut`); the desktop app's window keeps its panel at every width.
  const edgeToEdge = edgeToEdgeOf(useStudioHost(), presentation);
  const panelClass = edgeToEdge ? "" : framedPanelClass("app");
  return (
    <OwnWindowContext value={true}>
      <div data-rail-entry-window={entry.id} className="flex min-h-0 flex-1 gap-2">
        {list === undefined ? null : (
          <div
            data-rail-entry-list=""
            className="flex shrink-0 flex-col"
            style={{ width: `${listWidth}px` }}
          >
            <PlaceListColumn
              list={list}
              tabs={tabs}
              tabId={tabs.active.id}
              context={contextFor(list.featureId)}
            />
          </div>
        )}
        <main className={`flex min-h-0 flex-1 flex-col ${panelClass}`}>
          {/* The page scrolls in the panel, as in a tab of Studio's window, so a Home longer than
              the window never makes the window scroll with its frame (HAL-22735). It is positioned,
              so an absolute child such as MonthBars' screen-reader text is placed in it, not
              against the window, which it would make taller (HAL-22787). */}
          <div data-rail-entry-page="" className="relative min-h-0 flex-1 overflow-y-auto">
            {page}
          </div>
        </main>
      </div>
    </OwnWindowContext>
  );
}

/** The context a page in the window gets: its items and places open here or in Studio's window. */
function useEntryContext(
  { shell, contextFor }: RailEntryWindowProps,
  openTo: (location: TabLocation) => void,
): (featureId: string) => WorkspaceContext {
  return useCallback(
    (featureId: string): WorkspaceContext => {
      const items = { kinds: shell.contributions.itemKinds, contextFor };
      const openItem = (item: ItemRef, options?: OpenItemOptions) =>
        openTo(itemLocationOf(item, items, options));
      return {
        ...contextFor(featureId),
        openItem,
        openItemInNewTab: (item) => openItem(item),
        openPlace: (place) => openTo({ key: place, title: placeNames[place].label }),
      };
    },
    [shell, contextFor, openTo],
  );
}

/**
 * The page the window opens on: the one the entry's click opens, else the first sidebar place it
 * holds, else Home.
 */
export function entryLocation(entry: RailEntry): TabLocation {
  if (entry.opens === homeLocation.key) return homeLocation;
  if (entry.opens !== undefined) return { key: entry.opens, title: entry.label };
  const place = entry.holds.find(isSidebarPlace);
  return place === undefined ? homeLocation : { key: place, title: placeNames[place].label };
}
