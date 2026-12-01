import type { ViewRef } from "../view.ts";
import type { Ordered } from "./point-store.ts";

/**
 * The kind of folder the window has open (HAL-20673 rail flows, section 0): a workspace project
 * has `workspace.yaml` at its root; a code folder has none, and keeps its items under `.halonic/`.
 */
export type FolderKind = "workspace-project" | "code-folder";

/** The open folder's git state, an axis apart from its kind. */
export type FolderGitState =
  | "repository"
  | "not-a-repository"
  | "inside-a-larger-repository"
  | "no-git-program";

/**
 * What the rail's rules may know about the open folder (`shell.rail-entries`). Every rule gets
 * the same facts, so no feature reads files or git to decide whether its entry shows.
 */
export interface FolderFacts {
  readonly kind: FolderKind;
  /**
   * Whether the folder holds items: always for a workspace project; for a code folder, while
   * `.halonic/` holds a file a registered kind places.
   */
  readonly hasItems: boolean;
  /** Whether a workspace project has a top-level folder no kind places, such as `src/`. */
  readonly hasCodeFolderInside: boolean;
  readonly git: FolderGitState;
  /** Whether the runs source holds at least one run for this folder. */
  readonly runsRecorded: boolean;
  /** How many Inbox items wait for an answer. */
  readonly waitingCount: number;
}

/**
 * Where the rail reads the open folder's facts. The app builds one per open folder from the
 * services that know them, so the shell itself reads no files or git (rail flows, line 6).
 */
export interface FolderFactsSource {
  /** The facts as they are now. */
  readonly facts: FolderFacts;
  /**
   * False while the facts' first full reading is still coming, as when the folder's paths are
   * listed only once the rail listens; `subscribe`'s listener is called when it turns true. Until
   * then the rail names no entry that appears (`shell.rail-entry-announce`), since those entries
   * were the folder's from the start. Left out, the facts are complete from the first read.
   */
  readonly settled?: boolean | undefined;
  /** Calls `listener` whenever the facts may have changed; returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

/**
 * The rail entries a feature may add. The set is fixed by design (the layout in HAL-20617): a feature
 * can't make up a sub-app. It is a list of names only, kept here so a misspelt entry fails at once;
 * the order, name, icon and rule belong to each entry.
 * Home and Settings are left out because the shell adds them itself.
 */
export const railEntryIds = ["code", "library", "messenger", "inbox", "runs", "changes"] as const;

/** One of the rail entries a feature may add. */
export type RailEntryId = (typeof railEntryIds)[number];

/** Any entry the rail shows: a feature's, or the shell's Home and Settings. */
export type ShownRailEntryId = RailEntryId | "home" | "settings";

/** One entry in the icon rail: a sub-app, its icon and when it shows. */
export interface RailEntry extends Ordered {
  readonly id: ShownRailEntryId;
  /** The name in the entry's tooltip and for screen readers, such as "Inbox". */
  readonly label: string;
  /** The icon's name, such as `inbox`. */
  readonly icon: string;
  /**
   * Where the entry sits among the features' entries: lower comes first, ties by `id`. The shell
   * keeps Home first and Settings at the bottom whatever the orders.
   */
  readonly order: number;
  /**
   * The places the sub-app holds, such as `library` and `agents`. An item's tab belongs to the
   * place its kind registers (`ItemKindContribution.place`), so `agent/acme/sorter` is in Agents;
   * list a kind here only when no place lists it, as `file` for Code. The entry is selected while
   * the active tab is in one of them (`shell.rail`).
   */
  readonly holds: readonly string[];
  /**
   * The key of the page a click opens, such as `inbox`, or `undefined` while the sub-app has no
   * page of its own yet.
   */
  readonly opens: string | undefined;
  /** Whether the entry shows for a folder with these facts. */
  shows(facts: FolderFacts): boolean;
}

/**
 * The rail's entries as a page reads them: the ones shown now, among every one added. The More
 * page (`MorePageProps.rail`) and Home (`StudioPageProps.rail`) get the same two lists, so both
 * follow the rail by the same rules.
 */
export interface RailEntriesNow {
  /** The entries the open folder shows, in the rail's order (`rail.shown(facts, kept)`). */
  readonly shown: readonly RailEntry[];
  /** Every entry a feature added, the ones the open folder hides too. */
  readonly every: readonly RailEntry[];
}

/**
 * The page a rail entry brings to the Studio window (`shell.rail-entry-page`), for a sub-app that
 * is no sidebar place, such as Messenger. Its view gets `PlaceListPageProps`, as a place's page
 * does.
 */
export interface RailEntryPage extends ViewRef {
  /**
   * The page's own list, which the window draws in its list column in place of the places, from
   * a window 900px wide, as a place's `listColumn` (`PlaceContribution.listColumn`). Its view gets
   * `PlaceSlotProps`, and shares the tab's open item with the page. Leave it out for a page that
   * lists nothing of its own.
   */
  readonly listColumn?: ViewRef;
}

/** A rail entry a feature adds through `rail.add`. */
export interface RailEntryContribution extends RailEntry {
  readonly id: RailEntryId;
  /**
   * The view the Studio window draws at the entry's `opens`, on the desktop and on a phone. Only
   * an entry whose `opens` is a key of its own may bring one: a sidebar place draws its own page
   * (`places.add`), and one key has one page. Leave it out for an entry that opens a place.
   */
  readonly page?: RailEntryPage;
}

/** Home's entry: the shell adds it, and it shows for every folder. */
export const homeRailEntry: RailEntry = {
  id: "home",
  label: "Home",
  icon: "home",
  order: 0,
  holds: ["home"],
  opens: "home",
  shows: () => true,
};

/** Settings' entry: the shell adds it at the bottom, apart from the others, for every folder. */
export const settingsRailEntry: RailEntry = {
  id: "settings",
  label: "Settings",
  icon: "settings",
  order: 0,
  // Settings opens a dialog over the page, so no tab is ever in it.
  holds: [],
  opens: undefined,
  shows: () => true,
};
