import type { MenuEntry } from "@halonicjs/studio-kit";
import { useCallback } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import {
  isSidebarPlace,
  type PlaceContribution,
  type PlaceSlotProps,
  placeNames,
  type ShownPlace,
} from "../points/frame.ts";
import type { HomeViewContribution } from "../points/home.ts";
import type { ItemKindContribution } from "../points/item-kinds.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailContributions } from "../points/rail-points.ts";
import { PlacesList } from "../sidebar/places-list.tsx";
import { currentLocation, homeLocation, type TabLocation, type TabSet } from "../tabs/tab-set.ts";
import type { ViewRef } from "../view.ts";
import { LoadedView } from "../view-loading.tsx";
import type { WorkspaceContext } from "../workspace-context.ts";
import { itemOfLocationKey } from "./item-view.tsx";
import { usePlaceOpenItem } from "./place-open-items.ts";

/**
 * A list the window draws in its list column: a place's, a rail entry's page's or an item kind's
 * `listColumn`, with the key its open item is kept under: the place's id, the key the entry opens,
 * or the item's location key.
 */
export interface FrameList {
  /** The place's id, such as `changes`, or the item's location key, such as `code/workspace/files`. */
  readonly key: string;
  /** The feature that added the place, the rail entry or the kind. */
  readonly featureId: string;
  readonly listColumn: ViewRef;
  /**
   * The list's own page as a tab opens it, for a place's list and an entry page's: a row picked
   * while the tab shows a place the list lists as a section opens it. None for an item kind's
   * list, which only shows on its own items.
   */
  readonly page?: TabLocation | undefined;
  /**
   * Whether the list sits under the sidebar's Studio | Files switch, as a place's, Home's and an
   * item kind's do (`shell.rail-frame`). The list of a rail entry's page takes the whole column
   * instead (`shell.rail-entry-page`).
   */
  readonly underSwitch: boolean;
}

/** Looks up an item kind, as `shell.contributions.itemKinds` does. */
export interface ItemKindLookup {
  get(kind: string): Registered<ItemKindContribution> | undefined;
}

/**
 * The list the page at `locationKey` brings to the window's list column: its place's, for the
 * place's own page (`changes`) or one of its sub-pages (`changes/…`), or its item kind's, for an
 * item (`kind/hub/id`), or the one a rail entry's page brings for that key
 * (`shell.rail-entry-page`). The order is `StudioPage`'s: places, then entry pages, then items.
 * Else the list of the place or entry page whose list lists the page's place as a section
 * (`pull-requests` in `listOwners` lists in `changes`, `shell.list-column-sections`). `undefined`
 * for any other page, or a place, entry page or kind without one.
 */
export function frameListAt(
  places: readonly Registered<PlaceContribution>[],
  kinds: ItemKindLookup | undefined,
  entryPage: RailContributions["page"] | undefined,
  locationKey: string,
  listOwners?: ReadonlyMap<string, string>,
): FrameList | undefined {
  for (const place of places) {
    const listColumn = place.listColumn;
    if (isAt(locationKey, place.id) && listColumn !== undefined) {
      return {
        key: place.id,
        featureId: place.featureId,
        listColumn,
        page: pageOfPlace(place.id),
        underSwitch: true,
      };
    }
  }
  const page = entryPage?.(locationKey);
  if (page !== undefined) {
    if (page.listColumn === undefined) return undefined;
    return {
      key: page.id,
      featureId: page.featureId,
      listColumn: page.listColumn,
      page: { key: page.id, title: page.title },
      underSwitch: false,
    };
  }
  const item = itemOfLocationKey(locationKey);
  const kind = item === undefined ? undefined : kinds?.get(item.kind);
  if (kind?.listColumn !== undefined) {
    return {
      key: locationKey,
      featureId: kind.featureId,
      listColumn: kind.listColumn,
      underSwitch: true,
    };
  }
  const placeKey = locationKey.split("/")[0] ?? locationKey;
  const owner = listOwners?.get(placeKey);
  // The owner is a place or the page an entry brings, never an item. And no owners the second
  // time, so an owner that is itself listed elsewhere can't loop.
  return owner === undefined ? undefined : frameListAt(places, undefined, entryPage, owner);
}

/** A sidebar place's page as a tab opens it, under the place's name. */
function pageOfPlace(id: string): TabLocation | undefined {
  return isSidebarPlace(id) ? { key: id, title: placeNames[id].label } : undefined;
}

/**
 * Home's list for the window's list column (`shell.home-view`), while the page at `locationKey` is
 * Home and a feature set Home's view. Home is a place, so the column shows it as it shows a place's
 * own list, under the Studio | Files switch. `undefined` while the rail leaves Home out
 * (`leftOut`): the person picked another entry that opened no page, so the column keeps that
 * entry's places while the tab stays on Home (`shell.rail-frame`), and Home's page draws the list
 * itself.
 */
export function homeListAt(
  view: Registered<HomeViewContribution> | undefined,
  locationKey: string,
  leftOut: ReadonlySet<string> | undefined,
): FrameList | undefined {
  if (view === undefined || locationKey !== homeLocation.key) return undefined;
  if (leftOut?.has(homeLocation.key) === true) return undefined;
  return {
    key: homeLocation.key,
    featureId: view.featureId,
    listColumn: view.listColumn,
    underSwitch: true,
  };
}

/** Whether the page at `locationKey` is the page at `key` or one of its sub-pages. */
function isAt(locationKey: string, key: string): boolean {
  return locationKey === key || locationKey.startsWith(`${key}/`);
}

/** Props for {@link PlaceListColumn}. */
export interface PlaceListColumnProps {
  readonly list: FrameList;
  readonly tabs: TabSet;
  /** The active tab, whose open item the list shares with the page. */
  readonly tabId: string;
  /** The context of the feature that added the place, the rail entry or the kind. */
  readonly context: WorkspaceContext;
  /** The rows below the list: the places it lists, such as Pull requests below Changes, and Help. */
  readonly sections?: ListSections | undefined;
}

/**
 * The rows a list column shows below its list: the places it lists as sections, then Help and
 * Settings, as the Places list ends (`shell.help-menu`), and the announcer the rows speak through.
 */
export interface ListSections {
  readonly places: readonly ShownPlace[];
  /** The window's announcer, for "Opened … in a new tab." after a Ctrl-click on a row. */
  readonly announcer: Announcer;
  /** The Help menu's entries, from `helpMenuEntries`. Without any, there's no Help row. */
  readonly help?: readonly MenuEntry[] | undefined;
  /** Opens Settings. Without it, there's no Settings row. */
  readonly onSettings?: (() => void) | undefined;
}

/** Whether a list column has any row to show below its list. */
function hasRows(sections: ListSections | undefined): sections is ListSections {
  if (sections === undefined) return false;
  const help = sections.help?.length ?? 0;
  return sections.places.length > 0 || help > 0 || sections.onSettings !== undefined;
}

/**
 * A place's or an item kind's own list in the window's list column (`shell.rail-frame`), in place
 * of the places, or the list of a rail entry's page (`shell.rail-entry-page`), or, on Home, the
 * list of Home's view (`shell.home-view`). It shares the active tab's open item with the page, so a
 * row picked here opens there. The list is its own scroll area, so one longer than the column
 * scrolls and the rows below it stay put. It says nothing while it loads: the page beside it names
 * itself.
 *
 * Below the list, a row for each place it lists as a section, with its signal
 * (`shell.list-column-sections`). While the tab shows one of those, no item of the list is marked
 * open, and a row picked in the list opens the list's own page with it: the place's, or the rail
 * entry's. Then the Help row, just above Settings where the column has one, so Help stays one
 * click away beside every list (`shell.help-menu`). The line above the rows is their divider; a
 * second one shows only between the section rows and Help.
 */
export function PlaceListColumn(props: PlaceListColumnProps) {
  const { list, tabs, tabId, context, sections } = props;
  const { open, setOpen } = usePlaceOpenItem(tabs, tabId, list.key);
  const onPage = isAt(currentLocation(tabs.active).key, list.key);
  const pick = useCallback(
    (id: string | undefined) => {
      if (!onPage && list.page !== undefined) tabs.openHere(list.page);
      setOpen(id);
    },
    [onPage, tabs, list.page, setOpen],
  );
  return (
    <div data-place-list={list.key} className="flex min-h-0 flex-1 flex-col">
      <div data-place-list-scroll="" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <LoadedView<PlaceSlotProps>
          key={list.key}
          view={list.listColumn}
          props={{ context, open: onPage ? open : undefined, setOpen: pick }}
        />
      </div>
      {hasRows(sections) ? (
        <div data-place-sections="" className="shrink-0 border-t border-border p-2">
          <PlacesList
            places={sections.places}
            tabs={tabs}
            announcer={sections.announcer}
            help={sections.help}
            onSettings={sections.onSettings}
            divider="below-places"
          />
        </div>
      ) : null}
    </div>
  );
}
