import type { PlaceContribution, PlaceSlotProps } from "../points/frame.ts";
import type { ItemKindContribution } from "../points/item-kinds.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailContributions } from "../points/rail-points.ts";
import type { TabSet } from "../tabs/tab-set.ts";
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
 * `undefined` for any other page, or a place, entry page or kind without one.
 */
export function frameListAt(
  places: readonly Registered<PlaceContribution>[],
  kinds: ItemKindLookup | undefined,
  entryPage: RailContributions["page"] | undefined,
  locationKey: string,
): FrameList | undefined {
  for (const place of places) {
    const listColumn = place.listColumn;
    const at = locationKey === place.id || locationKey.startsWith(`${place.id}/`);
    if (at && listColumn !== undefined) {
      return { key: place.id, featureId: place.featureId, listColumn };
    }
  }
  const page = entryPage?.(locationKey);
  if (page !== undefined) {
    if (page.listColumn === undefined) return undefined;
    return { key: page.id, featureId: page.featureId, listColumn: page.listColumn };
  }
  const item = itemOfLocationKey(locationKey);
  const kind = item === undefined ? undefined : kinds?.get(item.kind);
  if (kind?.listColumn === undefined) return undefined;
  return { key: locationKey, featureId: kind.featureId, listColumn: kind.listColumn };
}

/** Props for {@link PlaceListColumn}. */
export interface PlaceListColumnProps {
  readonly list: FrameList;
  readonly tabs: TabSet;
  /** The active tab, whose open item the list shares with the page. */
  readonly tabId: string;
  /** The context of the feature that added the place or the kind. */
  readonly context: WorkspaceContext;
}

/**
 * A place's or an item kind's own list in the window's list column (`shell.rail-frame`), in place
 * of the places, or the list of a rail entry's page (`shell.rail-entry-page`). It shares the active
 * tab's open item with the page, so a row picked here opens there. It says nothing while it loads:
 * the page beside it names itself.
 */
export function PlaceListColumn({ list, tabs, tabId, context }: PlaceListColumnProps) {
  const { open, setOpen } = usePlaceOpenItem(tabs, tabId, list.key);
  return (
    <div data-place-list={list.key} className="flex min-h-0 flex-1 flex-col">
      <LoadedView<PlaceSlotProps>
        key={list.key}
        view={list.listColumn}
        props={{ context, open, setOpen }}
      />
    </div>
  );
}
