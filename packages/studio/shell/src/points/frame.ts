import type { SectionIconName } from "@halonicjs/studio-kit";
import type { ViewRef } from "../view.ts";
import type { WorkspaceContext } from "../workspace-context.ts";
import type { Ordered } from "./point-store.ts";

/**
 * A card in the stack shown for a selection, such as an agent, step or run.
 * Ids are unique per selection.
 */
export interface CardContribution extends Ordered, ViewRef {
  /** What is selected when the card shows, such as `agent` or `arrow`. */
  readonly for: string;
}

/**
 * The window's side panel, such as the Assistant's (`shell.panel-window`): one per window, on the
 * right of the content area, with a title bar button that opens and closes it. The window draws
 * the first by `order`. Its view gets `PanelWindowViewProps`.
 */
export interface PanelWindowContribution extends Ordered, ViewRef {
  /** The title bar button's words and the panel's name: "Assistant". */
  readonly title: string;
  /**
   * The shortcut the feature binds to open and close it, as a keybinding writes it: "Ctrl+Alt+I".
   * The button shows it in its tooltip and names it in `aria-keyshortcuts`; the feature binds it.
   */
  readonly keys?: string;
}

/**
 * A feature's dialogs, such as the dialog of a plugin command picked in Ctrl K. The window draws
 * the view once, on the desktop and on a phone, and it draws nothing while none of its dialogs is
 * open. Its dialogs are modal, so where it sits doesn't matter.
 */
export interface DialogHostContribution extends Ordered, ViewRef {}

/** An item in the status bar or the title bar, such as the run target picker. */
export interface BarItemContribution extends Ordered, ViewRef {}

/**
 * A strip under the top bar, such as the first-run bar: at the top of the panel on the desktop,
 * under the top bar on a phone, after the engine's line. The view decides when it shows, from its
 * context (`shown()` names the page); a view that draws nothing takes no room.
 */
export interface StripContribution extends Ordered, ViewRef {}

/** One item of the Help menu, such as "Start over". */
export interface HelpItem {
  /** Unique in its group. */
  readonly id: string;
  readonly label: string;
  /**
   * A sentence under the label that says what the item does, such as Start over's "Copies Acme to
   * a new folder…". The menu wraps it rather than cutting it, and the phone's More page shows it too.
   */
  readonly description?: string | undefined;
  /** Called when the item is picked. */
  run(): void;
}

/**
 * A group of items in the Help menu, such as First run's **Show the guide again** and **Start over**.
 * The menu lists the groups by `order`, each under its `title` and a divider between them.
 */
export interface HelpContribution extends Ordered {
  /** The group's name, shown over its items, such as "First run"; left out, the items stand alone. */
  readonly title?: string;
  /** The group's items now, read each time the sidebar draws; none leaves the group out. */
  items(context: WorkspaceContext): readonly HelpItem[];
  /**
   * Calls `listener` whenever the items may have changed, so the sidebar reads them again. Returns
   * a function that stops the calls. Left out, the items are read again only when the window redraws.
   */
  subscribe?(context: WorkspaceContext, listener: () => void): () => void;
}

/** An entry in the phone's bottom bar. */
export interface PhoneBarContribution extends Ordered, ViewRef {
  readonly label: string;
  readonly icon: string;
  /** A count shown on the entry, or `undefined` for none. */
  badge?(context: WorkspaceContext): number | undefined;
}

/**
 * Where a settings section's values live, which also decides its group in served Studio's and the
 * phone's settings list:
 * - `workspace`: in the open workspace's files, listed under the workspace's name;
 * - `display`: in the app's profile on this computer (or the browser, when served), such as the theme;
 * - `host`: in the user profile where Halonic runs, never in a workspace file, such as the assistant.
 *
 * On a phone in the desktop app, `display` and `host` sections share the "On this computer" group.
 */
export const settingsScopes = ["workspace", "display", "host"] as const;

/** Where a settings section's values live. */
export type SettingsScope = (typeof settingsScopes)[number];

/**
 * What a settings section is about, which decides its group in the desktop app's Settings dialog,
 * in this order (HAL-19539): `general` (Appearance, Formats), `agents` (Models, Trust, Agent
 * sandbox), `connections` (account and connections: Connections, Remote), `keyboard`, and `about`,
 * which comes last. Served Studio and the phone list still group by {@link SettingsScope}.
 */
export const settingsGroupNames = [
  "general",
  "agents",
  "connections",
  "keyboard",
  "about",
] as const;

/** What a settings section is about: one of {@link settingsGroupNames}. */
export type SettingsGroupName = (typeof settingsGroupNames)[number];

/**
 * A section in the settings container, which the shell owns. The container writes the group
 * headings and sorts by group, then `order`, so a feature never writes a heading itself.
 */
export interface SettingsSectionContribution extends Ordered, ViewRef {
  readonly title: string;
  readonly scope: SettingsScope;
  /**
   * The desktop app's Settings group the section shows in. Required, so a new section never lands
   * in a place nobody chose.
   */
  readonly group: SettingsGroupName;
  /**
   * The section's icon, in the dialog's list and the phone's. A section without one shows the
   * Settings gear on the phone and no icon in the dialog.
   */
  readonly icon?: SectionIconName;
  /**
   * The line under the section's name in the phone's settings list, or `undefined` for none: its
   * current values in one line, parts separated by " · " ("System theme · characters on"). It may
   * answer later, as a section that asks the engine does; the list shows the name alone until then.
   */
  summary?(context: WorkspaceContext): string | undefined | Promise<string | undefined>;
  /**
   * The one line the container draws under the section's name (and its saved or workspace line),
   * 8px below it, in the muted small text, or `undefined` for none. The container owns this gap
   * and the 20px before the section's view, so a view puts no top margin of its own and writes
   * no description paragraph. A function may answer later, as `summary` does, and sees the
   * `place` the dialog shows: the line is left out until it does.
   */
  description?:
    | string
    | ((
        context: WorkspaceContext,
        place: "app" | "served",
      ) => string | undefined | Promise<string | undefined>);
  /**
   * Whether the section has a problem to look at. The dialog's list then marks its row with a
   * warning triangle (flow-settings 3.1), so a problem isn't hidden until someone opens the
   * section. It may answer later; the row has no mark until then.
   */
  attention?(context: WorkspaceContext): boolean | Promise<boolean>;
  /**
   * Whether the section shows at all, for one that depends on what the host offers, as Remote
   * does. A section with it is left out of the list, the dialog and Ctrl K until it calls `set`
   * with `true`, and leaves again on `false`. The shell calls it once per window and calls the
   * function it gives back when the window goes. A section without it always shows.
   */
  available?(context: WorkspaceContext, set: (available: boolean) => void): () => void;
  /** `false` leaves the section out on a phone, as Developer does. */
  readonly phone?: false;
  /**
   * `false` leaves out the line "Part of Acme." under
   * a workspace section's name, for a section whose values aren't files in the workspace, as Trust's.
   */
  readonly workspaceLine?: false;
}

/**
 * A view the sidebar can show instead of the Studio's places, such as the workspace's file tree.
 * While any feature adds one, the sidebar's header gets a switch between "Studio" (the places,
 * which the shell draws itself) and each added view by its `label`, in `order`. The shell knows
 * nothing about what a view shows: it loads `view` only while it is the shown one.
 */
export interface SidebarViewContribution extends Ordered, ViewRef {
  /** The name on the switch, such as "Files". */
  readonly label: string;
  /**
   * A button the header shows only while this view is shown, such as "New file". The shell calls
   * `run` with the feature's context for the open workspace.
   */
  readonly action?: SidebarViewAction;
}

/** A button in the sidebar's header that belongs to one {@link SidebarViewContribution}. */
export interface SidebarViewAction {
  /** The button's name for screen readers and its tooltip, such as "New file". */
  readonly label: string;
  /** The outline icon's name, such as `plus`. */
  readonly icon: string;
  /** Called when the button is pressed. */
  run(context: WorkspaceContext): void;
}

/**
 * The sidebar's places, in the only order they are shown (component specs 24.4 S2): places only,
 * no agents, workflows or pins. A place whose feature hasn't added it isn't listed.
 */
export const sidebarPlaces = [
  "home",
  "inbox",
  "agents",
  "workflows",
  "routines",
  "library",
  "runs",
  "changes",
  // Grouped places come last, so each group's places stay together under its heading.
  "overview",
  "team",
  "pull-requests",
] as const;

/** One of the sidebar's places. */
export type SidebarPlace = (typeof sidebarPlaces)[number];

/** Whether a location's key is one of the sidebar's places, such as `inbox`. */
export function isSidebarPlace(key: string): key is SidebarPlace {
  return (sidebarPlaces as readonly string[]).includes(key);
}

/** A group of places under one heading in the sidebar, such as Team (HAL-17510 flows, Choice P1). */
export type PlaceGroup = "team";

/** Each group's heading. The shell owns it, so no feature draws a heading of its own. */
export const placeGroupNames: Readonly<Record<PlaceGroup, string>> = {
  team: "Team",
};

/** A place's name and icon, the same wherever the place shows. */
export interface PlaceName {
  /** The place's name in the sidebar, the phone's bar and More page, a tab's title and the palette. */
  readonly label: string;
  /** The outline icon's name; the shell fills it when the place is where you are. */
  readonly icon: string;
  /** The group the sidebar shows the place under; left out for the places at the top. */
  readonly group?: PlaceGroup;
}

/**
 * The name and icon of each place (component specs 24.4 and the glossary). The shell owns them,
 * not the feature that adds the place, so a place is called the same everywhere.
 */
export const placeNames: Readonly<Record<SidebarPlace, PlaceName>> = {
  home: { label: "Home", icon: "home" },
  inbox: { label: "Inbox", icon: "inbox" },
  agents: { label: "Agents", icon: "agents" },
  workflows: { label: "Workflows", icon: "workflows" },
  routines: { label: "Routines", icon: "routines" },
  library: { label: "Library", icon: "library" },
  runs: { label: "Runs", icon: "runs" },
  changes: { label: "Changes", icon: "changes" },
  overview: { label: "Overview", icon: "overview", group: "team" },
  team: { label: "Spend and seats", icon: "team", group: "team" },
  "pull-requests": { label: "Pull requests", icon: "pull-requests", group: "team" },
};

/**
 * What a place shows next to its name. Nothing shows at zero. A `count` shows the number
 * (Changes); `new` shows it too and sets the place's name semibold, as an unread row's title
 * (the Inbox's new items, `shell.place-new-signal`); `problems` shows it after "!" in the warning
 * colour (Spend and seats, Pull requests); `running` shows the still 6px running dot (Runs).
 */
export interface PlaceSignal {
  readonly mark: "count" | "new" | "problems" | "running";
  readonly value: number;
  /** What a screen reader hears after the place's name, such as "2 waiting", "2 problems" or "1 running". */
  readonly spoken: string;
}

/**
 * A place in the sidebar, such as Agents, and the page it opens. One feature adds each place;
 * its name and icon come from the shell's `placeNames`.
 */
export interface PlaceContribution extends ViewRef {
  readonly id: SidebarPlace;
  /** The place's signal now, or `undefined` for none. */
  signal?(context: WorkspaceContext): PlaceSignal | undefined;
  /**
   * Calls `listener` whenever the signal may have changed, such as a run starting, so the sidebar
   * reads `signal` again. Returns a function that stops the calls. Leave it out for a signal
   * that only changes when the tabs do.
   */
  subscribeSignal?(context: WorkspaceContext, listener: () => void): () => void;
  /**
   * The place's own list, which the window draws in its list column under the Studio | Files
   * switch, in place of the places (`shell.rail-frame`), from a window 900px wide while Studio is
   * picked; while another view is picked, the place's page draws it. Its view gets {@link PlaceSlotProps}; a row
   * carries its item's id in `data-row-id` and takes the focus on its `role="gridcell"`, as the
   * kit's `List` rows do. Leave it out for a place that lists nothing of its own.
   */
  readonly listColumn?: ViewRef;
}

/**
 * What a place's list column and its page both get, and Home's slots too (`HomeSlotProps`). The
 * shell keeps which item is open, one for each tab, so a row picked in the list column shows in
 * the page, and what's open stays when the window crosses 900px.
 */
export interface PlaceSlotProps {
  /** The context of the feature that added the place. */
  readonly context: WorkspaceContext;
  /** The id of the item open in the page, such as a change's, or `undefined` for none. */
  readonly open: string | undefined;
  /** Opens an item in the page, or none with `undefined`. */
  readonly setOpen: (id: string | undefined) => void;
}

/** A place as the sidebar shows it now: its name and icon, and its signal if there is one. */
export interface ShownPlace extends PlaceName {
  readonly id: SidebarPlace;
  /** The signal to show, or `undefined` when there is none or its value is zero. */
  readonly signal: PlaceSignal | undefined;
  /** What a screen reader hears: the name, then the signal's words, such as "Inbox, 2 waiting". */
  readonly spokenName: string;
}

/** How the sidebar shows a place with this signal: nothing is shown or heard for a zero. */
export function showPlace(id: SidebarPlace, signal: PlaceSignal | undefined): ShownPlace {
  const name = placeNames[id];
  const shown = signal !== undefined && signal.value > 0 ? signal : undefined;
  return {
    id,
    ...name,
    signal: shown,
    spokenName: shown === undefined ? name.label : `${name.label}, ${shown.spoken}`,
  };
}

/**
 * The focused apps Halonic starts in a window of their own (`shell.focused-apps`), as the desktop
 * shell names their windows: every rail entry but Settings (`shell.rail-entry-window`), and `ask`,
 * quick ask's box over other apps. The Start menu's Halonic Inbox and Halonic Messenger open theirs.
 */
export const focusedAppIds = [
  "home",
  "code",
  "library",
  "messenger",
  "inbox",
  "runs",
  "changes",
  "ask",
] as const;

/** One of the {@link focusedAppIds}. */
export type FocusedAppId = (typeof focusedAppIds)[number];

/**
 * A feature's focused app: the one view a focused app's window shows, on the approved frame,
 * without Studio's tabs, places or status bar (`shell.focused-apps`). Its view gets
 * `PlaceViewProps`, with the feature's context for the open workspace.
 */
export interface FocusedAppContribution extends ViewRef {
  readonly id: FocusedAppId;
  /** The app's page name, first in the window's title: "Inbox". */
  readonly title: string;
  /**
   * Draws the view inside the frame's one white panel. Leave it out for a view that draws its own
   * list on the frame and its own panel beside it, as the Messenger does.
   */
  readonly panel?: boolean;
  /**
   * Draws the view straight on a see-through window, without the frame or its panel: quick ask's
   * box, which floats over other apps and draws its own edge and shadow.
   */
  readonly floating?: boolean;
}
