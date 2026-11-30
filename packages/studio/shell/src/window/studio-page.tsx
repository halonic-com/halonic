import { useNarrow, usePresentation } from "@halonicjs/studio-kit";
import { useContext, useMemo } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import { HomePage } from "../home/home-page.tsx";
import { cardsTheRailShows } from "../home/home-rail.ts";
import { HomeView } from "../home/home-view.tsx";
import { TabPageContext } from "../item-page/remembered-view.ts";
import { BackLinkSlotProvider } from "../page/back-link-slot.tsx";
import { PageBackLink } from "../page/page-back-link.tsx";
import type { PhonePageMemory } from "../phone/page-memory.tsx";
import { type PlaceSlotProps, placeNames } from "../points/frame.ts";
import type { ItemKindContribution, ItemRef } from "../points/item-kinds.ts";
import type { ItemPageSectionContribution } from "../points/layout.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailEntriesNow } from "../points/rail.ts";
import { SearchPage } from "../search/search-page.tsx";
import { searchPageWords } from "../search/search-page-names.ts";
import type { Shell } from "../shell.ts";
import { homeLocation, type TabLocation, type TabSet } from "../tabs/tab-set.ts";
import type { ViewRef } from "../view.ts";
import { LoadedView } from "../view-loading.tsx";
import type { WorkspaceContext } from "../workspace-context.ts";
import { ItemView, itemOfLocationKey } from "./item-view.tsx";
import { phonePagesTab, placeOpenItemsOf, usePlaceOpenItem } from "./place-open-items.ts";

/** What a place's view gets: the context of the feature that added the place. */
export interface PlaceViewProps {
  readonly context: WorkspaceContext;
  /**
   * The sub-page a phone pushed above the place's list (`openPlaceList`), the part of the page's
   * key after `place/`, such as `skill` for `library/skill`. It is `undefined` on the place's own
   * page, and always on the desktop, which has no such pages.
   */
  readonly sub?: string;
  /**
   * On a phone, what this page keeps while pages pushed above it are open (`openPlacePage`), as
   * the phone draws the page fresh when Back returns to it. `undefined` on the desktop, whose tab
   * keeps the view drawn.
   */
  readonly memory?: PhonePageMemory;
}

/**
 * What the page of a place with its own list column gets (`shell.rail-frame`), and a rail entry's
 * page too (`shell.rail-entry-page`): the place's props, the open item the shell keeps for the
 * tab, and whether the window draws the list. While it doesn't, the page draws the feature's own
 * list view, with the same props: one pane at a time under 900px and on a phone, and beside its
 * content while the sidebar's switch shows Files or another view (a place's page only).
 */
export interface PlaceListPageProps extends PlaceViewProps, PlaceSlotProps {
  /** Whether the window's list column shows the place's list, so the page leaves it out. */
  readonly listInFrame: boolean;
}

/** Props for {@link StudioPage}. */
export interface StudioPageProps {
  /** The place the tab shows. */
  readonly location: TabLocation;
  readonly shell: Shell;
  readonly tabs: TabSet;
  readonly announcer: Announcer;
  readonly contextFor: (featureId: string) => WorkspaceContext;
  /** Shows an item's back link above its page, as the desktop does; the phone has its own Back. */
  readonly backLink?: boolean;
  /** The phone page's memory, handed to a place's view (`PlaceViewProps`). */
  readonly memory?: PhonePageMemory | undefined;
  /** The tab that shows the page, whose open item a place's page gets; the phone's pages have none. */
  readonly tabId?: string | undefined;
  /**
   * Whether the sidebar shows a view other than Studio, such as Files. The list column then shows
   * that view, so a place's page, or an item's, draws its own list (`shell.rail-frame`).
   */
  readonly sidebarViewShown?: boolean | undefined;
  /**
   * Whether the list column leaves Home out for another rail entry's places (the window's
   * `useWindowColumn().homeLeftOut`). Home's page then draws its view's list itself too.
   */
  readonly homeLeftOut?: boolean | undefined;
  /**
   * The rail's entries (the window's `useWindowColumn().page.rail`): the ones the open folder
   * shows, and every one a feature added. Home leaves out a section whose entry was added and
   * isn't shown, such as Recent runs while Runs' rule hides Runs (`shell.home-sections`). Left
   * out, Home shows every section.
   */
  readonly rail?: RailEntriesNow | undefined;
}

/**
 * The page for a tab's place (`shell.studio-window`): Home with the cards features added, a
 * Search page for "Search: <words>", the view of a place a feature added, or the page a rail
 * entry brings for its own key, such as Messenger's (`shell.rail-entry-page`). The view is imported
 * the first time a tab shows the place, with "Loading _page_" while it loads
 * (`shell.view-loading-state`). A view that fails to load is "This page stopped working", from the
 * `PageErrorBoundary` round every tab's page and round the phone's page, whose **Reload page**
 * imports it again.
 *
 * A tab on an item (`kind/hub/id`) shows the `open` view of the kind a feature added
 * (`shell.item-tabs`), given the item and that feature's context, imported the first time a tab
 * shows the kind. An item of a kind no feature added shows nothing. With `backLink`, an item
 * whose kind names its `place` gets a "← Workflows" link, which its `ItemPage` draws above the
 * header (`shell.page-back-link`).
 */
export function StudioPage({
  location,
  shell,
  tabs,
  announcer,
  contextFor,
  backLink = false,
  memory,
  tabId = phonePagesTab,
  sidebarViewShown = false,
  homeLeftOut = false,
  rail,
}: StudioPageProps) {
  const { contributions } = shell;
  if (location.key === homeLocation.key) {
    const cards = cardsTheRailShows(contributions.home.cards(), rail);
    const sections = <HomePage cards={cards} contextFor={contextFor} />;
    const view = contributions.home.view();
    if (view === undefined) {
      return sections;
    }
    return (
      <HomeView
        view={view}
        context={contextFor(view.featureId)}
        sections={sections}
        name={location.title}
        tabs={tabs}
        tabId={tabId}
        listInPage={sidebarViewShown || homeLeftOut}
      />
    );
  }
  const words = searchPageWords(location);
  if (words !== undefined) {
    return (
      <SearchPage
        words={words}
        tabs={tabs}
        announcer={announcer}
        providers={contributions.search.providers()}
        contextFor={contextFor}
        kinds={contributions.itemKinds}
        notAnswering={shell.engine.words.notAnswering}
      />
    );
  }
  const place = contributions.places.list().find((added) => {
    const rest = location.key.slice(added.id.length + 1);
    return (
      location.key === added.id || (location.key.startsWith(`${added.id}/`) && !rest.includes("/"))
    );
  });
  if (place !== undefined) {
    const sub = location.key.slice(place.id.length + 1);
    return (
      <PlaceView
        place={place}
        name={location.title}
        context={contextFor(place.featureId)}
        {...(sub === "" ? {} : { sub })}
        memory={memory}
        tabs={tabs}
        tabId={tabId}
        sidebarViewShown={sidebarViewShown}
        namesPageItem
      />
    );
  }
  const entryPage = contributions.rail.page(location.key);
  if (entryPage !== undefined) {
    return (
      <PlaceView
        place={entryPage}
        name={location.title}
        context={contextFor(entryPage.featureId)}
        memory={memory}
        tabs={tabs}
        tabId={tabId}
        // An entry page's list takes the whole column, whatever the switch shows.
        sidebarViewShown={false}
      />
    );
  }
  const item = itemOfLocationKey(location.key);
  const kind = item === undefined ? undefined : contributions.itemKinds.get(item.kind);
  if (item !== undefined && kind !== undefined) {
    const view = (
      <ItemPageView
        kind={kind}
        location={location}
        item={item}
        context={contextFor(kind.featureId)}
        sections={contributions.itemPage.sectionsFor(kind.kind)}
        contextFor={contextFor}
        tabs={tabs}
        tabId={tabId}
        sidebarViewShown={sidebarViewShown}
      />
    );
    if (!backLink || kind.place === undefined) {
      return view;
    }
    const parent = { key: kind.place, title: placeNames[kind.place].label };
    return (
      <BackLinkSlotProvider
        value={<PageBackLink parent={parent} tabs={tabs} announcer={announcer} />}
      >
        {view}
      </BackLinkSlotProvider>
    );
  }
  return null;
}

/** A page that keeps an open item and may bring its own list column: a place's or a rail entry's. */
type ListedPage = ViewRef & { readonly id: string; readonly listColumn?: ViewRef | undefined };

/**
 * A place's page, or a rail entry's. Every such view gets the open item the shell keeps for its
 * tab and `listInFrame`, which only a page with a list column reads (`PlaceListPageProps`). The
 * window draws that list from 900px on the desktop, where the frame draws the list column; for a
 * place, only while the sidebar shows Studio rather than another view. With `namesPageItem`, which
 * only a sidebar place's page gets, the view's context has `setPageItem` (`shell.page-item`).
 */
function PlaceView({
  place,
  name,
  context,
  sub,
  memory,
  tabs,
  tabId,
  sidebarViewShown,
  namesPageItem = false,
}: {
  readonly place: ListedPage;
  readonly name: string;
  readonly context: WorkspaceContext;
  readonly sub?: string;
  readonly memory: PhonePageMemory | undefined;
  readonly tabs: TabSet;
  readonly tabId: string;
  readonly sidebarViewShown: boolean;
  readonly namesPageItem?: boolean;
}) {
  const { open, setOpen } = usePlaceOpenItem(tabs, tabId, place.id);
  const wide = usePresentation() === "desktop" && !useNarrow();
  const setPageItem = usePageItemSetter(tabs, place.id, namesPageItem);
  return (
    <LoadedView<PlaceListPageProps>
      view={place}
      name={name}
      props={{
        context: setPageItem === undefined ? context : { ...context, setPageItem },
        open,
        setOpen,
        listInFrame: wide && !sidebarViewShown && place.listColumn !== undefined,
        ...(sub === undefined ? {} : { sub }),
        ...(memory === undefined ? {} : { memory }),
      }}
    />
  );
}

/**
 * An item's page, given the open item the shell keeps for its tab under the item's location key
 * and `listInFrame`, which only a kind with a list column reads. The window draws that list from
 * 900px on the desktop, as it does a place's: only while the sidebar shows Studio rather than
 * another view, such as Files, which then has the column.
 */
function ItemPageView({
  kind,
  location,
  tabs,
  tabId,
  sidebarViewShown,
  ...shown
}: {
  readonly kind: Registered<ItemKindContribution>;
  readonly location: TabLocation;
  readonly item: ItemRef;
  readonly context: WorkspaceContext;
  readonly sections: readonly Registered<ItemPageSectionContribution>[];
  readonly contextFor: (featureId: string) => WorkspaceContext;
  readonly tabs: TabSet;
  readonly tabId: string;
  readonly sidebarViewShown: boolean;
}) {
  const { open, setOpen } = usePlaceOpenItem(tabs, tabId, location.key);
  const wide = usePresentation() === "desktop" && !useNarrow();
  const listInFrame = wide && !sidebarViewShown && kind.listColumn !== undefined;
  return (
    <ItemView
      {...shown}
      kind={kind}
      name={location.title}
      step={location.step}
      asked={location.asked}
      list={{ open, setOpen, listInFrame }}
    />
  );
}

/**
 * The `setPageItem` of a place's view in a desktop tab: it keeps the item in the window's open
 * items for that tab and place, the same function while both stay. A page outside a tab, such as
 * the phone's, or a page that doesn't name one (`names` false), such as a rail entry's, gets none.
 */
function usePageItemSetter(
  tabs: TabSet,
  placeId: string,
  names: boolean,
): WorkspaceContext["setPageItem"] | undefined {
  const page = useContext(TabPageContext);
  const tabId = page?.tabId;
  const locationKey = page?.locationKey;
  return useMemo(() => {
    if (!names || tabId === undefined || locationKey === undefined) return undefined;
    const openItems = placeOpenItemsOf(tabs);
    return (item) => openItems.setPageItem(tabId, placeId, locationKey, item);
  }, [tabs, placeId, names, tabId, locationKey]);
}
