import type { ComponentType } from "react";
import type { ItemKindContribution, ItemRef } from "../points/item-kinds.ts";
import type { ItemPageSectionContribution } from "../points/layout.ts";
import type { Registered } from "../points/point-store.ts";
import { LoadedView } from "../view-loading.tsx";
import type { WorkspaceContext } from "../workspace-context.ts";
import { type SectionsProps, useSectionsComponent } from "./item-page-sections.tsx";

/** A section another feature adds to an item's page, as the page that lists them sees it. */
export interface ItemPageSectionListing {
  readonly id: string;
  /** The section's name, such as "Triggers". */
  readonly title: string;
}

/**
 * What an item kind's `open` view gets: the item its tab shows and the context of the feature
 * that added the kind, and `Sections`, which draws the sections other features add to the kind's
 * page (`shell.item-page-sections`). The page decides where `<Sections />` goes; a page without
 * it shows none. A page that lists its parts as pages reads the sections from `sections` and
 * draws each one with `<Sections only={id} />`.
 */
export interface ItemViewProps {
  readonly item: ItemRef;
  readonly context: WorkspaceContext;
  readonly Sections: ComponentType<SectionsProps>;
  /** The sections other features add to the page, in order; absent reads as none. */
  readonly sections?: readonly ItemPageSectionListing[];
  /** The part of the page the item was opened on (`openItem`'s `step`), if it was asked for one. */
  readonly step?: string;
  /** How many times the page was asked for a `step`, so a page that is open can tell it was asked again. */
  readonly asked?: number;
  /**
   * The id of the item open in the page, which the shell keeps for the tab and shares with the
   * kind's `listColumn` (`shell.rail-frame`), or `undefined` for none. Only a kind with a list
   * column reads it.
   */
  readonly open?: string | undefined;
  /** Opens an item in the page, or none with `undefined`, and marks it in the kind's list column. */
  readonly setOpen?: ((id: string | undefined) => void) | undefined;
  /**
   * Whether the window's list column shows the kind's `listColumn`, so the page leaves its own
   * list out: from 900px on the desktop, while the sidebar's switch shows Studio. Absent reads as
   * `false`.
   */
  readonly listInFrame?: boolean | undefined;
}

/** The open item and `listInFrame` the shell gives an item's page; see {@link ItemViewProps}. */
export type ItemListProps = Pick<ItemViewProps, "open" | "setOpen" | "listInFrame">;

/**
 * The item a tab's place points at, read from its key `kind/hub/id`, the same as a deep link.
 * The id keeps any further `/`. Home, places and searches give `undefined`.
 */
export function itemOfLocationKey(key: string): ItemRef | undefined {
  const [kind, hub, ...rest] = key.split("/");
  const id = rest.join("/");
  if (kind === undefined || hub === undefined || kind === "" || hub === "" || id === "") {
    return undefined;
  }
  return { kind, hub, id };
}

/**
 * Draws an item with its kind's `open` view, imported the first time a tab shows that kind, with
 * "Loading _page_" while it loads.
 */
export function ItemView({
  kind,
  name,
  item,
  context,
  sections,
  contextFor,
  step,
  asked,
  list,
}: {
  readonly kind: ItemKindContribution;
  /** The page's name, for "Loading _page_" while the view loads: the tab's title. */
  readonly name: string;
  readonly item: ItemRef;
  readonly context: WorkspaceContext;
  /** The sections other features add to this kind's page, in order. */
  readonly sections: readonly Registered<ItemPageSectionContribution>[];
  /** The context of the feature that added a section. */
  readonly contextFor: (featureId: string) => WorkspaceContext;
  /** The part of the page to open on, from the tab's place. */
  readonly step?: string | undefined;
  /** How many times the place was asked for a step, from the tab's place. */
  readonly asked?: number | undefined;
  /** The tab's open item and whether the window draws the kind's list, for the `open` view. */
  readonly list?: ItemListProps | undefined;
}) {
  const Sections = useSectionsComponent(item, sections, contextFor);
  return (
    <LoadedView<ItemViewProps>
      view={kind.open}
      name={name}
      props={{
        item,
        context,
        Sections,
        sections: sections.map(({ id, title }) => ({ id, title })),
        ...(step === undefined ? {} : { step }),
        ...(asked === undefined ? {} : { asked }),
        ...list,
      }}
    />
  );
}
