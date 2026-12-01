import type { ReactNode } from "react";
import type { StudioHost } from "../engine/engine-words.ts";
import type { MorePageSwitcher } from "../phone/more-page.tsx";
import type { KeyboardPlatform } from "../points/keybindings.ts";
import type { ResourceWatch } from "../resources/resource-watch.ts";
import type { Shell } from "../shell.ts";
import type { WelcomeStart } from "../welcome/start-status.ts";
import type { OpenAppWindow } from "./app-windows.ts";
import type { SentItems } from "./sent-items.ts";
import type { StudioWorkspace } from "./studio-workspace.ts";
import type { ChosenFormat } from "./window-format.tsx";
import type { StudioSwitcher } from "./with-actions.ts";

/** Props for {@link StudioWindow}. */
export interface StudioWindowProps {
  /** The registered features and the window's announcer, close stack, engine and toasts. */
  readonly shell: Shell;
  /** The open workspace: its tabs, Recent, save state and services. */
  readonly workspace: StudioWorkspace;
  /** Where the Studio runs; only the desktop app binds the window keys (Ctrl T, Ctrl W, …). */
  readonly host: StudioHost;
  /** Decides Ctrl or ⌘ in the key hints and the keys. */
  readonly platform: KeyboardPlatform;
  /** The language of the Studio's words, such as `en`, set on `<html lang>`. */
  readonly language: string;
  /**
   * The system's region format as a language tag, such as `nl-NL`, read by the desktop app.
   * Formats' "Follow this computer" uses it; without it Formats follows the browser's language.
   */
  readonly regionFormat?: string | undefined;
  /** The format chosen in Settings → Formats, which the window's times follow over the region's. */
  readonly chosenFormat?: ChosenFormat | undefined;
  /**
   * The sidebar's workspace switcher, once the app has a workspace menu (T3). The menu is a list of
   * rows, or a function of the window's actions for rows that open a page (**Workspace settings…**).
   */
  readonly switcher?: StudioSwitcher | undefined;
  /** The phone's More page switcher row, once the app has a workspace picker (T3). */
  readonly phoneSwitcher?: MorePageSwitcher | undefined;
  /** The workspace's header badges, such as "Not trusted yet · Review", on the desktop. */
  readonly badges?: ReactNode;
  /**
   * What the workspace opens over the window on the desktop and on a phone, such as the trust
   * check, which a refused start opens where no header badge shows.
   */
  readonly dialogs?: ReactNode;
  /** The header badge on the phone's More page, on its own line under the workspace row. */
  readonly phoneBadge?: ReactNode;
  /**
   * The engine's resource report, for the status bar item with Halonic's memory and free disk
   * space. The desktop app passes it; a served browser and a phone don't show the item.
   */
  readonly resources?: ResourceWatch | undefined;
  /** Halonic's start, for the status bar's "Getting runs ready…"; only the desktop app passes it. */
  readonly start?: WelcomeStart | undefined;
  /**
   * This place has no host settings yet, so Settings and Ctrl K leave out the `host` sections
   * (Assistant, Agent sandbox, About Halonic): a served browser until `halonic serve` gives the
   * page the computer's settings (HAL-6159 design, section 5).
   */
  readonly withoutHostSettings?: boolean | undefined;
  /**
   * Opens a sub-app in a window of its own, on this window's workspace (`shell.rail-entry-window`):
   * the desktop app's. Left out, as in a browser or on a phone, the rail entries have no menu and
   * the palette no "Open … in new window".
   */
  readonly openAppWindow?: OpenAppWindow | undefined;
  /** The pages sub-apps' own windows send this window to open in its active tab; the desktop app's. */
  readonly sentItems?: SentItems | undefined;
}
