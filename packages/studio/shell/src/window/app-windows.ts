import type { CommandContribution } from "../points/commands.ts";
import type { FocusedAppContribution } from "../points/frame.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailEntry, ShownRailEntryId } from "../points/rail.ts";
import type { Shell } from "../shell.ts";

/**
 * A sub-app that opens in a window of its own (`shell.rail-entry-window`): every rail entry but
 * Settings, which is no sub-app. The desktop shell names the window after it.
 */
export type AppWindowId = Exclude<ShownRailEntryId, "settings">;

/**
 * Opens a sub-app's own window on the workspace Studio's window has open, or brings it forward:
 * the desktop app's (`open_app_window`). Where the host has none, as in a browser or on a phone,
 * the rail entry menu and the palette's "Open … in new window" are left out.
 */
export type OpenAppWindow = (id: AppWindowId) => void;

/**
 * The sub-apps whose own window the desktop shell grants what its page needs to open a workspace
 * (HAL-22694). The others' windows are refused `reopen_folder` until HAL-22634 grants them, so
 * neither the rail entry menu nor the palette offers them yet.
 */
const offeredAppWindows: ReadonlySet<AppWindowId> = new Set<AppWindowId>(["messenger", "inbox"]);

/**
 * The sub-app a rail entry opens in its own window, or `undefined` for Settings and for an entry
 * whose window can't open a workspace yet (`offeredAppWindows`).
 */
export function appWindowIdOf(id: ShownRailEntryId): AppWindowId | undefined {
  if (id === "settings" || !offeredAppWindows.has(id)) return undefined;
  return id;
}

/**
 * The palette's "Open <sub-app> in new window", one for each entry the rail shows that has a
 * window it can offer (`shell.rail-entry-window`, rail flows line 37). The desktop's only: a phone
 * has no windows.
 *
 * @example
 * appWindowCommands(column.entries, openAppWindow); // [{ title: "Open Inbox in new window", … }, …]
 */
export function appWindowCommands(
  entries: readonly RailEntry[],
  openAppWindow: OpenAppWindow,
): readonly Registered<CommandContribution>[] {
  return entries.flatMap((entry) => {
    const id = appWindowIdOf(entry.id);
    if (id === undefined) return [];
    return [
      {
        id: `shell.open-in-new-window.${id}`,
        title: `Open ${entry.label} in new window`,
        phone: false,
        featureId: "shell",
        run: () => openAppWindow(id),
      },
    ];
  });
}

/** What an app window draws: its focused app and, for a rail entry's own window, the entry. */
export interface AppWindowContent {
  readonly app: Registered<FocusedAppContribution>;
  /**
   * The rail entry whose page the window draws (`shell.rail-entry-window`), when no feature added
   * a focused app of its own for it. `undefined` for an app with its own view, such as the Inbox.
   */
  readonly entry?: Registered<RailEntry> | undefined;
}

/**
 * What the window labelled `label` draws (`shell.focused-apps`, `shell.rail-entry-window`): the
 * focused app a feature added under that label, which wins, else a rail entry's own window built
 * from the entry itself, with its label as the title. `undefined` for any other label, such as
 * Studio's own window's, and for an entry no feature added.
 *
 * @example
 * appWindowFor(shell, "runs"); // { app: { id: "runs", title: "Runs", … }, entry: runsEntry }
 */
export function appWindowFor(shell: Shell, label: string): AppWindowContent | undefined {
  const { focusedApps, rail } = shell.contributions;
  const app = focusedApps.list().find((added) => added.id === label);
  if (app !== undefined) return { app };
  const id = appWindowIdAt(label);
  const entry = id === undefined ? undefined : rail.entry(id);
  if (id === undefined || entry === undefined) return undefined;
  return { app: entryApp(id, entry), entry };
}

/** The label as a sub-app, or `undefined` when no rail entry has that id. */
function appWindowIdAt(label: string): AppWindowId | undefined {
  return appWindowIds.find((id) => id === label);
}

/** Every sub-app with a window of its own, in the rail's fixed set. */
const appWindowIds: readonly AppWindowId[] = [
  "home",
  "code",
  "library",
  "messenger",
  "inbox",
  "runs",
  "changes",
];

/**
 * The focused app of a rail entry's own window. It has no view of its own, as the window draws the
 * entry's page; `view` and `load` only name that, for the error a failed page shows.
 */
function entryApp(
  id: AppWindowId,
  entry: Registered<RailEntry>,
): Registered<FocusedAppContribution> {
  return {
    id,
    title: entry.label,
    featureId: entry.featureId,
    view: "RailEntryWindow",
    load: () => import("./rail-entry-window.tsx"),
  };
}
