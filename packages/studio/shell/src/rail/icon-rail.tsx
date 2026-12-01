import {
  DashedRingIcon,
  PlaceIcon,
  RailButton,
  type RailButtonProps,
  SettingsIcon,
} from "@halonicjs/studio-kit";
import { type ReactNode, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import type { Registered } from "../points/point-store.ts";
import type { RailEntry } from "../points/rail.ts";
import { usePageHeadingFocus } from "../tabs/history-moves.ts";
import { openLocation } from "../tabs/open-location.ts";
import { currentLocation, type TabSet } from "../tabs/tab-set.ts";
import type { OpenAppWindow } from "../window/app-windows.ts";
import { isPlaceIconName } from "./place-icon-name.ts";
import type { RailColumn } from "./rail-column.ts";
import { RailDot } from "./rail-dot.tsx";
import { type RailArrivalOptions, useRailEntryAnnouncement } from "./rail-entry-announce.ts";
import { type RailEntryMenuOpeners, useRailEntryMenu } from "./rail-entry-menu.tsx";
import { type PlaceOfKind, selectedRailEntry } from "./rail-selection.ts";

/** Props for {@link IconRail}. */
export interface IconRailProps {
  /** The entries to show: `shell.contributions.rail.shown(facts, kept)`. Settings goes last. */
  readonly entries: readonly Registered<RailEntry>[];
  /**
   * The open workspace's tabs: a click opens there, and the active tab says which entry is
   * selected.
   */
  readonly tabs: TabSet;
  /** The place an item kind registers: `(kind) => contributions.itemKinds.get(kind)?.place`. */
  readonly placeOfKind: PlaceOfKind;
  /** Opens the Settings dialog: the window's `openSettings`. Without it, Settings isn't shown. */
  readonly onSettings?: (() => void) | undefined;
  /**
   * The window's selection, `useRailColumn`, when the list column follows the rail too: a click
   * picks the entry, so one with no page yet still shows as selected. Left out, the active tab
   * alone says which entry is selected.
   */
  readonly column?: RailColumn | undefined;
  /**
   * How many Inbox items wait, the folder facts' `waitingCount`: Inbox's entry shows it as its
   * count. Left out, no entry shows one.
   */
  readonly waitingCount?: number | undefined;
  /**
   * The window's announcer, for "Opened … in a new tab." after a Ctrl-click, a Cmd-click or a
   * middle click (`shell.rail-new-tab`), or Ctrl Enter (`shell.rail-new-tab-key`). Left out, an
   * entry opens in no new tab: those clicks and keys do what they do on an entry with no page.
   */
  readonly announcer?: Announcer | undefined;
  /**
   * Which entries the announcer may name when they appear, and from when
   * (`shell.rail-entry-announce`): the window's facts. Left out, any entry added after the
   * first draw.
   */
  readonly arrivals?: Omit<RailArrivalOptions, "announcer"> | undefined;
  /**
   * Whether each entry shows its name under its icon: at a tablet's width, the window's
   * `useNarrowWindow()` (`shell.rail-tablet`). Left out, the names are tooltips alone.
   */
  readonly names?: boolean | undefined;
  /**
   * Opens an entry's sub-app in a window of its own, from the entry's menu
   * (`shell.rail-entry-window`). Left out, as outside the desktop app, entries have no menu.
   */
  readonly openAppWindow?: OpenAppWindow | undefined;
}

/**
 * The icon rail on the window's left edge (`shell.rail`, build plan P3 on HAL-20617): a 64px
 * column on the frame, one `RailButton` per entry, 4px apart, the first level with the framed
 * panel's top and Settings apart at the bottom, 10px above the window's edge with the frame's 8px
 * (the approved mockup, v26 on HAL-20617). The entry that holds the active tab is selected, so
 * the selection follows a tab click, Back, a search result or a link as well as a click here. A
 * click opens the entry's page in the active tab and moves the focus to the page's `h1`; a click
 * on the selected entry, or on one with no page yet, leaves the tab as it is. Settings opens its dialog over the page and is never selected. The one white
 * dot rests on the selected entry and travels to a newly selected one (`RailDot`).
 *
 * The rail is a `nav` named "Apps", apart from the sidebar's "Places" (`shell.rail-current`). Only
 * the entry that holds the active tab's page is `aria-current="page"`; one picked that opened no
 * page is selected as `aria-current="true"`, so a screen reader doesn't hear it as the page.
 *
 * An entry that appears after the rail's first draw, as Code does once the folder has a code
 * folder inside, fades in; the dot stays on the selected entry and the focus where it was
 * (`shell.rail-entry-appears`), and the announcer names the entries that came
 * (`shell.rail-entry-announce`).
 *
 * At a tablet's width each entry shows its name under its icon (`shell.rail-tablet`), and the rail
 * is 72px wide so "Messenger" fits.
 *
 * A Ctrl-click, a Cmd-click or a middle click opens the entry's page in a new tab next to the
 * active one, which stays active, and the announcer says so, as a sidebar place does
 * (`shell.rail-new-tab`); Ctrl Enter (⌘ Enter on a Mac) on the focused entry does the same from
 * the keyboard (`shell.rail-new-tab-key`). Links in place of buttons come later. With
 * `openAppWindow`, a right-click, Shift F10 or the Menu key on an entry opens its menu
 * (`shell.rail-entry-window`).
 *
 * @example
 * <IconRail entries={shell.contributions.rail.shown(facts)} tabs={workspace.tabs}
 *   placeOfKind={(kind) => contributions.itemKinds.get(kind)?.place} onSettings={openSettings} />
 */
export function IconRail(props: IconRailProps) {
  const { entries, tabs, placeOfKind, onSettings, column, waitingCount, announcer } = props;
  const names = props.names === true;
  const subscribe = useCallback((listener: () => void) => tabs.subscribe(listener), [tabs]);
  useSyncExternalStore(subscribe, () => tabs.state);
  const focusNewPage = usePageHeadingFocus();
  const entryMenu = useRailEntryMenu(props.openAppWindow);
  // True from the rail's first draw on: an entry added after it has appeared, and fades in.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => setDrawn(true), []);
  const tabEntry = selectedRailEntry(entries, currentLocation(tabs.active), placeOfKind);
  const selected = column === undefined ? tabEntry : column.selected;
  const apps = entries.filter((entry) => entry.id !== "settings");
  const settings = entries.find((entry) => entry.id === "settings");
  useRailEntryAnnouncement(apps, { ...props.arrivals, announcer });

  const open = (entry: RailEntry) => {
    column?.pick(entry);
    // On an item the entry holds, the tab stays on it (HAL-20673 rail flows, line 32).
    if (entry.opens === undefined || entry.id === selected) return;
    tabs.openHere({ key: entry.opens, title: entry.label });
    focusNewPage();
  };
  // Only an entry with a page has something to open in a tab; the selection stays with the
  // active tab.
  const newTabOpener = (entry: RailEntry): Pick<RailButtonProps, "onOpenInNewTab"> => {
    const { opens } = entry;
    if (opens === undefined || announcer === undefined) return {};
    const location = { key: opens, title: entry.label };
    return { onOpenInNewTab: () => openLocation(tabs, announcer, location, true) };
  };

  return (
    <nav
      aria-label="Apps"
      data-icon-rail=""
      className={`relative flex h-full w-(--spacing-rail) shrink-0 flex-col items-center gap-1 pb-0.5 ${names ? namedWidth : ""}`}
    >
      <ul className="flex flex-col items-center gap-1">
        {apps.map((entry) => (
          <RailItem key={entry.id} appears={drawn} menu={entryMenu.openersFor(entry)}>
            <RailButton
              label={entry.label}
              icon={(isSelected) => <RailIcon name={entry.icon} selected={isSelected} />}
              selected={entry.id === selected}
              current={entry.id === tabEntry ? "page" : "true"}
              onSelect={() => open(entry)}
              {...newTabOpener(entry)}
              {...countOf(entry, waitingCount)}
            />
            {names ? <RailName label={entry.label} selected={entry.id === selected} /> : null}
          </RailItem>
        ))}
      </ul>
      {settings === undefined || onSettings === undefined ? null : (
        <div className={`mt-auto ${nameColumn}`}>
          <RailButton
            label={settings.label}
            icon={() => <SettingsIcon />}
            selected={false}
            onSelect={onSettings}
          />
          {names ? <RailName label={settings.label} selected={false} /> : null}
        </div>
      )}
      {/* The names move the buttons down, so the dot measures its place again. */}
      <RailDot
        selected={selected}
        layout={`${apps.map((entry) => entry.id).join(" ")}${names ? " named" : ""}`}
      />
      {entryMenu.menu}
    </nav>
  );
}

/**
 * One entry's place in the rail (`shell.rail-entry-appears`). An entry added after the rail's
 * first draw fades in over the kit's base time; the ones there from the start don't, so an opened
 * folder shows its rail at once. With reduced motion it is there at once too.
 */
function RailItem({
  appears,
  menu,
  children,
}: {
  /** Whether the rail was drawn before this entry came. */
  readonly appears: boolean;
  /** What opens the entry's menu: a right-click and its keys, on the button inside. */
  readonly menu: RailEntryMenuOpeners;
  readonly children: ReactNode;
}) {
  // Kept as it was when the entry came: a later draw of the rail must not start the fade again.
  const [appeared] = useState(appears);
  return (
    <li
      data-rail-appeared={appeared ? "" : undefined}
      className={appeared ? `${nameColumn} ${fadeIn}` : nameColumn}
      {...menu}
    >
      {children}
    </li>
  );
}

/**
 * The button with its name under it, when the rail shows names (`shell.rail-tablet`). There the
 * button's own area reaches over the name's 16px and the rail's whole 72px (the 40px button and
 * 16px on each side), so a tap on the name opens the entry as a tap on the icon does, a Ctrl-click
 * and a middle click included.
 */
const nameColumn = [
  "flex w-(--spacing-rail) flex-col items-center",
  "[&:has([data-rail-name])>:is(button,a)]:after:absolute",
  "[&:has([data-rail-name])>:is(button,a)]:after:-inset-x-4",
  "[&:has([data-rail-name])>:is(button,a)]:after:top-0",
  "[&:has([data-rail-name])>:is(button,a)]:after:-bottom-4",
].join(" ");

/**
 * While the rail shows names it is 72px wide, not 64px: "Messenger" in caption is 66px even set
 * tighter, so in 64px it ran into the panel. At 72px it has about 3px free on each side; the
 * buttons stay centred, and the dot measures its place again as the names come (look check
 * HAL-22653).
 */
const namedWidth = "[--spacing-rail:72px]";

/**
 * An entry's name under its icon at a tablet's width (`shell.rail-tablet`), in the text colour
 * while selected and muted otherwise. The button already has the name, so a screen reader doesn't
 * hear it twice. Caption is already the smallest size, so the names are set a little tighter. The
 * kit's theme drops Tailwind's tracking scale, so the spacing is written out.
 */
function RailName({ label, selected }: { readonly label: string; readonly selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-rail-name=""
      className={`max-w-full text-center text-caption leading-tight [letter-spacing:-0.025em] ${selected ? "text-fg" : "text-fg-muted"}`}
    >
      {label}
    </span>
  );
}

/** Opacity alone, so nothing moves: the buttons below take their place at once. */
const fadeIn =
  "transition-opacity duration-(--duration-base) ease-(--ease-enter) starting:opacity-0 motion-reduce:transition-none";

/**
 * The count an entry shows (HAL-20673 rail flows, line 36): Inbox's the waiting items, named
 * "Inbox, 3 waiting" for screen readers. The facts' one count is the Inbox's, so Home shows none
 * (line 28), and the kit's button hides a count of 0.
 */
function countOf(
  entry: RailEntry,
  waitingCount: number | undefined,
): Pick<RailButtonProps, "count"> {
  if (entry.id !== "inbox" || waitingCount === undefined) return {};
  return { count: { value: waitingCount, name: `${waitingCount} waiting` } };
}

/**
 * An entry's drawing: a place's own icon, filled while selected. The selected fill is the dark
 * glass in both themes, not the text colour, so the rail's white dot reads on it in dark too; the
 * edge stays in the text colour, so in dark the drawing still stands out from the dark circle
 * (`shell.rail-dot-seat`). The filled drawing's inner marks are cut-outs that show the circle,
 * which in dark is as dark as the glass, so in dark the outline lies over it and the marks read
 * in the text colour (`shell.rail-inner-mark`). Code and Messenger have no drawing in the kit yet
 * (the new icons, HAL-20465), so they show the dashed ring until then.
 */
function RailIcon({ name, selected }: { readonly name: string; readonly selected: boolean }) {
  if (!isPlaceIconName(name)) return <DashedRingIcon />;
  if (!selected) return <PlaceIcon name={name} />;
  return (
    <span data-rail-glass="" className={glassFill}>
      <PlaceIcon name={name} filled />
      <span data-rail-marks="" className={darkMarks}>
        <PlaceIcon name={name} />
      </span>
    </span>
  );
}

/**
 * Only the drawing's solid fill turns to glass; its edge keeps the text colour. The marks' layer
 * lies on the same cell, over the drawing.
 */
const glassFill =
  "grid *:col-start-1 *:row-start-1 *:size-full [&_[fill=currentColor]]:fill-rail-glass";

/** In light the cut-outs already read on the glass, so there the outline over them is clear. */
const darkMarks = "grid *:size-full [&_path]:stroke-[color:light-dark(transparent,currentColor)]";
