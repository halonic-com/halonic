import { type ReactNode, useCallback, useMemo, useSyncExternalStore } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import { isSidebarPlace } from "../points/frame.ts";
import type { Registered } from "../points/point-store.ts";
import {
  type FolderFacts,
  type FolderFactsSource,
  type RailEntry,
  railEntryIds,
  type ShownRailEntryId,
} from "../points/rail.ts";
import type { RailContributions } from "../points/rail-points.ts";
import { currentLocation, type TabLocation, type TabSet } from "../tabs/tab-set.ts";
import type { OpenAppWindow } from "../window/app-windows.ts";
import { IconRail } from "./icon-rail.tsx";
import { type RailColumn, useRailColumn } from "./rail-column.ts";
import { type PlaceOfKind, selectedRailEntry } from "./rail-selection.ts";

/** The rail's width, `--spacing-rail`: the title bar's start reaches over it too. */
export const RAIL_WIDTH = 64;

/**
 * The facts of a folder the app gave none for (`StudioWorkspace.folderFacts`): a workspace project
 * with items, so the rail shows the entries such a folder shows.
 */
export const workspaceProjectFacts: FolderFacts = {
  kind: "workspace-project",
  hasItems: true,
  hasCodeFolderInside: false,
  git: "repository",
  runsRecorded: false,
  waitingCount: 0,
};

/** What {@link useWindowRail} answers: the rail's entries now and the window's selection. */
export interface WindowRail {
  readonly entries: readonly Registered<RailEntry>[];
  /** Every entry the features added, the hidden ones too. */
  readonly every: readonly RailEntry[];
  readonly column: RailColumn;
  /** How many Inbox items wait, from the folder's facts: the count on Inbox's entry. */
  readonly waitingCount: number;
  /** The entries whose rule holds for the facts, without the one kept for the active tab. */
  readonly byRule: ReadonlySet<ShownRailEntryId>;
  /** Whether the facts had their first full reading (`FolderFactsSource.settled`). */
  readonly settled: boolean;
}

/**
 * The window's rail (`shell.rail-frame`): the entries the open folder's facts show, read again
 * each time the source says they changed, and the selection the rail and the list column share.
 * The entry the page you are on is in stays shown even when its rule hides it, so that page
 * never loses its entry. That page is the active tab's, or `phonePage` in the phone layout: a
 * phone keeps its own places, so its Messenger tab must not go while it shows Messenger and the
 * active tab is still on Home.
 */
export function useWindowRail(
  rail: RailContributions,
  source: FolderFactsSource | undefined,
  tabs: TabSet,
  placeOfKind: PlaceOfKind,
  phonePage?: TabLocation,
): WindowRail {
  const subscribe = useCallback(
    (listener: () => void) => source?.subscribe(listener) ?? noUnsubscribe,
    [source],
  );
  const facts = useSyncExternalStore(subscribe, () => source?.facts ?? workspaceProjectFacts);
  const settled = useSyncExternalStore(subscribe, () => source?.settled !== false);
  // Every entry asks the rail once per entry, so it is read again only when the facts change.
  const every = useMemo(() => everyEntry(rail, facts), [rail, facts]);
  const byRule = useMemo(
    (): ReadonlySet<ShownRailEntryId> => new Set(rail.shown(facts).map((entry) => entry.id)),
    [rail, facts],
  );
  const kept = selectedRailEntry(every, phonePage ?? currentLocation(tabs.active), placeOfKind);
  const entries = rail.shown(facts, kept);
  const column = useRailColumn(entries, tabs, placeOfKind);
  return { entries, every, column, waitingCount: facts.waitingCount, byRule, settled };
}

/** What the window needs for its rail. */
export interface WindowRailOptions {
  readonly rail: RailContributions;
  /** The open folder's facts, `StudioWorkspace.folderFacts`. */
  readonly source: FolderFactsSource | undefined;
  readonly tabs: TabSet;
  readonly placeOfKind: PlaceOfKind;
  /**
   * The phone's page while the window shows the phone layout, which isn't the active tab's. Its
   * entry is the one kept in the shown list. Left out, on the desktop, the active tab's page is.
   */
  readonly phonePage?: TabLocation | undefined;
  /** Opens Settings, from the rail's Settings button: the window's `openSettings`. */
  readonly onSettings: () => void;
  /** The window's announcer, which says an entry opened in a new tab (`shell.rail-new-tab`). */
  readonly announcer: Announcer;
  /**
   * Whether the rail shows each entry's name under its icon: the window's `useNarrowWindow()`,
   * true at a tablet's width (`shell.rail-tablet`). Left out, it shows none.
   */
  readonly names?: boolean | undefined;
  /** Opens an entry's own window from its menu; the desktop app's (`shell.rail-entry-window`). */
  readonly openAppWindow?: OpenAppWindow | undefined;
}

/** The window's rail, ready to place: the rail and what the sidebar beside it lists. */
export interface WindowRailParts {
  /** The `IconRail`, for the frame's `rail` slot. */
  readonly element: ReactNode;
  /** The entries the open folder shows, which the phone's bottom navigation reads too. */
  readonly entries: readonly RailEntry[];
  /** Every entry the features added, the ones the open folder hides too. */
  readonly every: readonly RailEntry[];
  /** The places other entries hold, which the list column beside the rail leaves out. */
  readonly leftOut: ReadonlySet<string>;
  /** Each place an entry holds besides the one it opens, to that one: `pull-requests` to `changes`. */
  readonly listOwners: ReadonlyMap<string, string>;
}

/**
 * The rail in the window (`shell.rail-frame`): the entries the folder shows and the selection the
 * rail and the list column share, with Settings at the rail's bottom.
 *
 * @example
 * const rail = useWindowRailParts({ rail: contributions.rail, source: workspace.folderFacts,
 *   tabs, placeOfKind, onSettings: openSettings, announcer });
 * <ShellFrame rail={rail.element} sidebar={<StudioSidebar … />} … />
 */
export function useWindowRailParts(options: WindowRailOptions): WindowRailParts {
  const { tabs, placeOfKind } = options;
  const { entries, every, column, waitingCount, byRule, settled } = useWindowRail(
    options.rail,
    options.source,
    tabs,
    placeOfKind,
    options.phonePage,
  );
  const listOwners = useMemo(() => listOwnersOf(every), [every]);
  return {
    element: (
      <IconRail
        entries={entries}
        tabs={tabs}
        placeOfKind={placeOfKind}
        onSettings={options.onSettings}
        column={column}
        waitingCount={waitingCount}
        announcer={options.announcer}
        arrivals={{ byRule, settled }}
        names={options.names}
        openAppWindow={options.openAppWindow}
      />
    ),
    entries,
    every,
    leftOut: placesOfOtherEntries(every, column.selected),
    listOwners,
  };
}

/**
 * Each place an entry holds besides the page it opens, to that page (`shell.list-column-sections`):
 * Changes holds Pull requests, so `pull-requests` maps to `changes`, whose list lists it. Only
 * places: an item kind an entry holds, as `file` in Code's, brings its own list or none, and its
 * tabs never show the entry's page list.
 */
export function listOwnersOf(every: readonly RailEntry[]): ReadonlyMap<string, string> {
  const owners = new Map<string, string>();
  for (const entry of every) {
    const opens = entry.opens;
    if (opens === undefined) continue;
    for (const held of entry.holds) {
      if (held !== opens && isSidebarPlace(held)) owners.set(held, opens);
    }
  }
  return owners;
}

function noUnsubscribe() {}

/**
 * Every entry the features added, whatever their rules say for these facts: each one in turn is
 * kept in the shown list.
 */
function everyEntry(rail: RailContributions, facts: FolderFacts): readonly RailEntry[] {
  const every = new Map<ShownRailEntryId, RailEntry>();
  for (const id of railEntryIds) {
    for (const entry of rail.shown(facts, id)) every.set(entry.id, entry);
  }
  return [...every.values()];
}

/**
 * The places the list column leaves out (`shell.rail-frame`): those another entry holds, shown
 * or hidden for this folder. A place no entry holds always shows, so none is out of reach. With
 * no entry selected, as on the Search page, every place shows.
 */
export function placesOfOtherEntries(
  every: readonly RailEntry[],
  selected: ShownRailEntryId | undefined,
): ReadonlySet<string> {
  if (selected === undefined) return new Set();
  return new Set(every.filter((entry) => entry.id !== selected).flatMap((entry) => entry.holds));
}
