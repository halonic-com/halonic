import type { MenuEntry } from "@halonicjs/studio-kit";
import { useCallback, useId, useState, useSyncExternalStore } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import { StatusBarItems } from "../frame/status-bar.tsx";
import type {
  BarItemContribution,
  PlaceContribution,
  ShownPlace,
  SidebarViewContribution,
} from "../points/frame.ts";
import type { HomeViewContribution } from "../points/home.ts";
import type { KeyboardPlatform } from "../points/keybindings.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailContributions } from "../points/rail-points.ts";
import { PlacesList } from "../sidebar/places-list.tsx";
import { SidebarResizeEdge } from "../sidebar/sidebar-resize-edge.tsx";
import { SidebarSearch } from "../sidebar/sidebar-search.tsx";
import { SidebarViews } from "../sidebar/sidebar-views.tsx";
import { SIDEBAR_DEFAULT_WIDTH } from "../sidebar/sidebar-width.ts";
import { WorkspaceSwitcher, type WorkspaceSwitcherProps } from "../sidebar/workspace-switcher.tsx";
import { currentLocation, type TabSet } from "../tabs/tab-set.ts";
import type { WorkspaceContext } from "../workspace-context.ts";
import {
  type FrameList,
  frameListAt,
  homeListAt,
  type ItemKindLookup,
  PlaceListColumn,
} from "./place-list-column.tsx";
import { useShownPlaces } from "./shown-places.ts";

const noViews: readonly Registered<SidebarViewContribution>[] = [];
const noOwners: ReadonlyMap<string, string> = new Map();

/**
 * The places `owner`'s list column lists below its own list (`shell.list-column-sections`), out
 * of their group: the column's own heading names where they are, so no "Team" heading shows.
 * `owner` is a place or the page a rail entry brings; an item's list owns none.
 */
function sectionsOf(
  shown: readonly ShownPlace[],
  owner: string,
  listOwners: ReadonlyMap<string, string>,
): readonly ShownPlace[] {
  return shown
    .filter(({ id }) => listOwners.get(id) === owner)
    .map(({ group: _group, ...place }) => place);
}

/** Props for {@link StudioSidebar}. */
export interface StudioSidebarProps {
  /**
   * Home and the places features added, in the sidebar's order: `shell.contributions.places.list()`.
   * Pass the same list each render (it doesn't change once the shell has started), or the
   * sidebar subscribes to the signals again each time.
   */
  readonly places: readonly Registered<PlaceContribution>[];
  /**
   * The places the list column leaves out, because another rail entry holds them: the window's
   * `useWindowRailParts().leftOut` (`shell.rail-frame`). Without it, every place shows.
   */
  readonly leftOut?: ReadonlySet<string> | undefined;
  /**
   * Each place another list column lists as a section, to the place or the rail entry's page that
   * owns that list, such as `pull-requests` to `changes` and `overview` to `messenger`: the
   * window's `useWindowRailParts().listOwners` (`shell.list-column-sections`). Without it, a list
   * shows only on its own pages.
   */
  readonly listOwners?: ReadonlyMap<string, string> | undefined;
  /**
   * Whether the sidebar shows the active page's own list (`shell.rail-frame`): a place's list,
   * Home's view's (`shell.home-view`) or an item kind's, in place of the places, under the
   * Studio | Files switch, with Help below it (`shell.help-menu`). The window sets it from 900px;
   * the Places drawer keeps the places.
   */
  readonly placeLists?: boolean | undefined;
  /** The item kinds features added, whose `listColumn` `placeLists` shows: `shell.contributions.itemKinds`. */
  readonly itemKinds?: ItemKindLookup | undefined;
  /**
   * The page a rail entry brings for a tab's key: `shell.contributions.rail.page`. With
   * `placeLists`, the sidebar shows that page's own list too (`shell.rail-entry-page`).
   */
  readonly entryPage?: RailContributions["page"] | undefined;
  /**
   * Home's view, when a feature set one: `shell.contributions.home.view()`. With `placeLists`, the
   * sidebar shows its list column while the active tab is on Home, as it shows a place's own list
   * (`shell.home-view`), unless the rail leaves Home out (`leftOut` holds `home`): the column then
   * keeps the picked entry's places, and Home's page draws the list. Without it, Home keeps the
   * places.
   */
  readonly homeView?: Registered<HomeViewContribution> | undefined;
  readonly tabs: TabSet;
  readonly announcer: Announcer;
  readonly platform: KeyboardPlatform;
  /** The context for a place's signal: `shell.services.contextFor(featureId, workspace)`. */
  readonly contextFor: (featureId: string) => WorkspaceContext;
  /** Opens the Ctrl K palette. */
  readonly onSearch: () => void;
  /** Opens Settings, from the Settings row last in the sidebar. Without it, there's no such row. */
  readonly onSettings?: (() => void) | undefined;
  /** The Help menu's entries, from `helpMenuEntries`; without any, there's no Help row. */
  readonly help?: readonly MenuEntry[] | undefined;
  /**
   * The views features added to the sidebar's Studio switch: `shell.contributions.sidebarViews.list()`.
   * Pass the same list each render. Without any, there is no switch.
   */
  readonly views?: readonly Registered<SidebarViewContribution>[] | undefined;
  /** The switch's picked tab, when the window keeps it; see `SidebarViews`. */
  readonly selectedView?: string | undefined;
  /** Called with the switch's tab the user picks, when the window keeps it. */
  readonly onSelectView?: ((id: string) => void) | undefined;
  /** The item at the bottom left, such as the account switcher: `shell.contributions.sidebarFooter.item()`. Pass the same object each render. */
  readonly footer?: Registered<BarItemContribution> | undefined;
  /** The workspace switcher, once the app has a workspace menu (T3); without it, none shows. */
  readonly switcher?: WorkspaceSwitcherProps | undefined;
  /**
   * The sidebar's width, when the window keeps it, so the title bar's tabs can start where the
   * framed panel does; with `onWidthChange`. Without it the sidebar keeps its own, from 264px.
   */
  readonly width?: number | undefined;
  /** Called with the width the resize edge sets, when the window keeps it. */
  readonly onWidthChange?: ((width: number) => void) | undefined;
  /** What Enter and a double-click on the edge go back to, when the window keeps the width. */
  readonly resetWidth?: number | undefined;
}

/**
 * The desktop sidebar (component specs 24.4): the workspace switcher, the Search box, then the
 * places and Settings, followed by its resize edge. It starts 264px wide and keeps the width the edge sets while
 * the window is open. It has no fill or line of its own: it sits on the window's halo, beside the
 * framed panel (`kit.framed-sidebar`), and no end padding, so its rows end 8px from the panel. In a narrow window the frame puts it in the Places drawer,
 * which sets its width and fill, and the edge hides itself.
 *
 * A place's signal is read again each time the tabs change, and each time its place says it
 * changed through `subscribeSignal`.
 *
 * @example
 * <StudioSidebar places={shell.contributions.places.list()} tabs={workspace.tabs}
 *   announcer={shell.announcer} platform={platform} contextFor={contextFor} onSearch={palette.show}
 *   onSettings={() => openSettings()} />
 */
export function StudioSidebar(props: StudioSidebarProps) {
  const { tabs, contextFor } = props;
  const sidebarId = useId();
  const [ownWidth, setOwnWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const width = props.width ?? ownWidth;
  const setWidth = props.onWidthChange ?? setOwnWidth;
  useSyncExternalStore(
    useCallback((listener) => tabs.subscribe(listener), [tabs]),
    () => tabs.state,
  );
  // Every place stays subscribed, so a place that comes back into the column has its signal.
  const shown = useShownPlaces(props.places, contextFor);
  const leftOut = props.leftOut;
  const places = leftOut === undefined ? shown : shown.filter(({ id }) => !leftOut.has(id));
  const listOwners = props.listOwners ?? noOwners;
  const listed = props.placeLists === true ? listedAt(props, listOwners) : undefined;
  // A place's, Home's or an item kind's list keeps the Studio | Files switch above it; an entry
  // page's list takes the whole column (`shell.rail-entry-page`).
  const listColumn =
    listed === undefined ? undefined : (
      <PlaceListColumn
        list={listed}
        tabs={tabs}
        tabId={tabs.active.id}
        context={contextFor(listed.featureId)}
        sections={{
          places: sectionsOf(shown, listed.key, listOwners),
          announcer: props.announcer,
          // Help and Settings give way with the places, so the list's rows end with them.
          help: props.help,
          onSettings: props.onSettings,
        }}
      />
    );

  return (
    <>
      <div id={sidebarId} style={{ width }} className="flex shrink-0 flex-col pt-2">
        <div className="flex shrink-0 flex-col gap-2 ps-2">
          {props.switcher === undefined ? null : <WorkspaceSwitcher {...props.switcher} />}
          <SidebarSearch platform={props.platform} onOpen={props.onSearch} />
        </div>
        {/* Only the places or the picked view scroll, inside the sidebar; the switcher, Search,
            the Studio | Files switch and the footer stay put (`shell.sidebar-scroll`). A place's
            or an item kind's own list sits under the switch; an entry page's takes the whole
            column. Either list scrolls itself. */}
        {listed !== undefined && !listed.underSwitch ? (
          listColumn
        ) : (
          <SidebarViews
            views={props.views ?? noViews}
            contextFor={contextFor}
            selected={props.selectedView}
            onSelect={props.onSelectView}
            places={
              <PlacesList
                places={places}
                tabs={tabs}
                announcer={props.announcer}
                onSettings={props.onSettings}
                help={props.help}
              />
            }
            settings={
              <PlacesList
                places={[]}
                tabs={tabs}
                announcer={props.announcer}
                onSettings={props.onSettings}
                help={props.help}
              />
            }
            list={listColumn}
          />
        )}
        {props.footer === undefined ? null : (
          <div data-sidebar-footer="" className="flex shrink-0 flex-col ps-2 pb-2">
            <StatusBarItems items={footerItems(props.footer)} contextFor={contextFor} />
          </div>
        )}
      </div>
      <SidebarResizeEdge
        width={width}
        sidebarId={sidebarId}
        onResize={setWidth}
        onResizeEnd={setWidth}
        reset={props.resetWidth}
      />
    </>
  );
}

/**
 * The list the active tab's page brings to the column: Home's view's on Home, unless the rail
 * leaves Home out, else `frameListAt`'s.
 */
function listedAt(
  props: StudioSidebarProps,
  listOwners: ReadonlyMap<string, string>,
): FrameList | undefined {
  const at = currentLocation(props.tabs.active).key;
  return (
    homeListAt(props.homeView, at, props.leftOut) ??
    frameListAt(props.places, props.itemKinds, props.entryPage, at, listOwners)
  );
}

/** The footer's one item as the list the bar items draw; the same array for the same item. */
const footerLists = new WeakMap<object, readonly Registered<BarItemContribution>[]>();
function footerItems(
  item: Registered<BarItemContribution>,
): readonly Registered<BarItemContribution>[] {
  const known = footerLists.get(item);
  if (known !== undefined) return known;
  const list = [item];
  footerLists.set(item, list);
  return list;
}
