import type { MenuEntry } from "@halonicjs/studio-kit";
import { type ReactNode, useMemo } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import { useNarrowWindow, useShortWindow } from "../frame/frame-effects.ts";
import type { PlaceContribution, SidebarViewContribution } from "../points/frame.ts";
import type { KeyboardPlatform } from "../points/keybindings.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailEntry } from "../points/rail.ts";
import type { PlaceOfKind } from "../rail/rail-selection.ts";
import { useWindowRailParts } from "../rail/window-rail.tsx";
import type { Shell } from "../shell.ts";
import type { WorkspaceSwitcherProps } from "../sidebar/workspace-switcher.tsx";
import { homeLocation, type TabLocation } from "../tabs/tab-set.ts";
import type { WorkspaceContext } from "../workspace-context.ts";
import type { OpenAppWindow } from "./app-windows.ts";
import type { StudioPageProps } from "./studio-page.tsx";
import { StudioSidebar } from "./studio-sidebar.tsx";
import type { StudioWorkspace } from "./studio-workspace.ts";

/** What {@link useWindowColumn} needs: the window's parts the rail and the list column read. */
export interface WindowColumnOptions {
  readonly contributions: Shell["contributions"];
  readonly workspace: StudioWorkspace;
  readonly placeOfKind: PlaceOfKind;
  /** The phone's page while the window shows the phone layout, so the rail keeps its entry. */
  readonly phonePage: TabLocation | undefined;
  /** Home and the places features added: `contributions.places.list()`, the same list each render. */
  readonly places: readonly Registered<PlaceContribution>[];
  readonly announcer: Announcer;
  readonly platform: KeyboardPlatform;
  readonly contextFor: (featureId: string) => WorkspaceContext;
  readonly onSearch: () => void;
  /** Opens Settings, from the rail's Settings button. */
  readonly onSettings: () => void;
  readonly help: readonly MenuEntry[];
  readonly switcher: WorkspaceSwitcherProps | undefined;
  /** The sidebar switch's picked tab and its setter, which the window keeps. */
  readonly view: { readonly selected: string; readonly select: (id: string) => void };
  /** Opens a rail entry's own window from its menu; the desktop app's (`shell.rail-entry-window`). */
  readonly openAppWindow?: OpenAppWindow | undefined;
  /** The column's width, its setter and its reset, from `useSidebarWidth().sidebar`. */
  readonly width: {
    readonly width: number;
    readonly onWidthChange: (width: number) => void;
    readonly resetWidth: number;
  };
}

/** The rail and the list column beside it, ready for the frame's `rail` and `sidebar` slots. */
export interface WindowColumn {
  readonly rail: ReactNode;
  readonly sidebar: ReactNode;
  /** The rail's entries the open folder shows, for the phone's bottom navigation. */
  readonly entries: readonly RailEntry[];
  /**
   * What each desktop tab's page gets from the rail (`StudioPageProps`). `homeLeftOut`: whether
   * the list column leaves Home out, because the person picked another rail entry while the tab
   * stays on Home; Home's page then draws its view's list itself (`shell.home-view`). `rail`: the
   * entries shown and every one added, by which Home leaves sections out (`shell.home-sections`)
   * and the phone's More page lists its rows (`shell.more-page`).
   */
  readonly page: Required<Pick<StudioPageProps, "homeLeftOut" | "rail">>;
}

/**
 * The window's rail and list column (`shell.rail-frame`): the rail with Settings at its bottom,
 * and the sidebar listing the selected entry's places and those no entry holds, or, from 900px,
 * the own list of the place, or the item's kind, the active tab shows, or of the place whose list
 * lists it.
 *
 * @example
 * const column = useWindowColumn({ contributions, workspace, placeOfKind, places, … });
 * <ShellFrame rail={column.rail} sidebar={column.sidebar} … />
 */
export function useWindowColumn(options: WindowColumnOptions): WindowColumn {
  const { contributions, workspace } = options;
  const { tabs } = workspace;
  // From 900px the column shows a place's own list; the Places drawer under it keeps the places.
  // Below it, a tablet's width, the rail shows its entries' names (`shell.rail-tablet`), unless
  // the window is too short for them: then its last entries and Settings would leave the window.
  const narrow = useNarrowWindow();
  const short = useShortWindow();
  const rail = useWindowRailParts({
    rail: contributions.rail,
    source: workspace.folderFacts,
    tabs,
    placeOfKind: options.placeOfKind,
    phonePage: options.phonePage,
    onSettings: options.onSettings,
    announcer: options.announcer,
    names: narrow && !short,
    openAppWindow: options.openAppWindow,
  });
  const views: readonly Registered<SidebarViewContribution>[] = useMemo(
    () => contributions.sidebarViews.list(),
    [contributions],
  );
  return {
    rail: rail.element,
    entries: rail.entries,
    page: {
      homeLeftOut: rail.leftOut.has(homeLocation.key),
      rail: { shown: rail.entries, every: rail.every },
    },
    sidebar: (
      <StudioSidebar
        places={options.places}
        leftOut={rail.leftOut}
        listOwners={rail.listOwners}
        placeLists={!narrow}
        itemKinds={contributions.itemKinds}
        entryPage={contributions.rail.page}
        homeView={contributions.home.view()}
        views={views}
        selectedView={options.view.selected}
        onSelectView={options.view.select}
        tabs={tabs}
        announcer={options.announcer}
        platform={options.platform}
        contextFor={options.contextFor}
        onSearch={options.onSearch}
        help={options.help}
        switcher={options.switcher}
        {...options.width}
        footer={contributions.sidebarFooter.item()}
      />
    ),
  };
}
