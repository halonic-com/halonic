import type { ViewRef } from "../view.ts";
import type { WorkspaceContext } from "../workspace-context.ts";
import type { SidebarPlace } from "./frame.ts";

/** Points at one item, the same way a deep link does: `kind/hub/id`. */
export interface ItemRef {
  readonly kind: string;
  readonly hub: string;
  readonly id: string;
}

/** What else a request to open an item can ask for, next to the {@link ItemRef}. */
export interface OpenItemOptions {
  /**
   * The part of the item's page to open on, such as a run's step entry. The kind's page decides
   * what a step is; one it doesn't know opens the page at the top.
   */
  readonly step?: string;
}

/** An entry in an item's ⋮ menu, such as "Run now". */
export interface ItemAction {
  readonly id: string;
  readonly label: string;
  run(item: ItemRef, context: WorkspaceContext): void | Promise<void>;
}

/** How an item's tab looks. */
export interface TabDescription {
  readonly label: string;
  /** Files of this item with unsaved changes; the tab shows them as dirty. */
  readonly unsavedFiles?: readonly string[];
}

/** How the tabs of one item kind behave. */
export interface TabBehaviour {
  describe(item: ItemRef, context: WorkspaceContext): TabDescription;
  /**
   * Whether the item still exists. The window asks again each time `subscribe` says the items
   * changed, and closes the tab of an item that's gone (`shell.gone-item-tabs`).
   */
  exists(item: ItemRef, context: WorkspaceContext): boolean;
  /**
   * Calls `listener` each time items of this kind may have come, gone or been named; returns the
   * way to stop. Without it the window never asks `exists`, so a gone item's tab stays open, and
   * never asks `describe` again, so a tab keeps the name it opened with (`shell.item-tab-names`).
   */
  subscribe?(listener: () => void, context: WorkspaceContext): () => void;
}

/**
 * A kind of item, such as an agent or a workflow: its label and icon, the
 * view that opens it, how one is created, its ⋮ menu and how its tab behaves.
 * Added with `studio.itemKinds.add`; one feature owns each kind.
 */
export interface ItemKindContribution {
  /** Unique, such as `agent`. Also the first part of a deep link. */
  readonly kind: string;
  readonly label: string;
  readonly icon: string;
  /**
   * The sidebar place that lists this kind, such as `workflows`. An item's page shows a back link
   * to it above its title: `ItemPage` draws it, and a view that doesn't render `ItemPage` renders
   * `PageBackLinkSlot` above its own title. Leave it out for a kind no place lists.
   */
  readonly place?: SidebarPlace;
  /** The view that shows an item of this kind in a tab. */
  readonly open: ViewRef;
  /**
   * The kind's own list, which the window draws in its list column in place of the places while
   * the active tab shows an item of this kind, from a window 900px wide (`shell.rail-frame`), as a
   * place's `listColumn`. Its view gets `PlaceSlotProps`, with the open item the shell keeps for
   * the tab; a row carries its item's id in `data-row-id` and takes the focus on its
   * `role="gridcell"`. The `open` view then gets `listInFrame` and leaves its own list out. Leave
   * it out for a kind whose page lists nothing of its own.
   */
  readonly listColumn?: ViewRef;
  /** The dialog that creates an item of this kind, when people can create one. */
  readonly create?: ViewRef;
  readonly actions?: readonly ItemAction[];
  readonly tab?: TabBehaviour;
}
