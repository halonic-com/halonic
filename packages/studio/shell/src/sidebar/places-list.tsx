import { HelpIcon, Menu, type MenuEntry, PlaceIcon, SettingsIcon } from "@halonicjs/studio-kit";
import { type ReactNode, useCallback, useId, useSyncExternalStore } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import {
  type PlaceGroup,
  type PlaceSignal,
  placeGroupNames,
  type ShownPlace,
} from "../points/frame.ts";
import { usePageHeadingFocus } from "../tabs/history-moves.ts";
import { LocationLink } from "../tabs/location-link.tsx";
import { openLocation } from "../tabs/open-location.ts";
import { currentLocation, type TabLocation, type TabSet } from "../tabs/tab-set.ts";
import { SignalCount } from "./signal-count.tsx";

/** Props for {@link PlacesList}. */
export interface PlacesListProps {
  /** The places to show, in the sidebar's order, from `showPlace` (only the ones added). */
  readonly places: readonly ShownPlace[];
  /** The open workspace's tabs: a pick opens there, and the active tab says where you are. */
  readonly tabs: TabSet;
  /** The window's announcer, for "Opened … in a new tab." after a Ctrl-click. */
  readonly announcer: Announcer;
  /**
   * The places above a tab's place, outermost first, as the tab's tooltip shows them. An item's
   * place is the first of them: on the workflow "Support reply", you are in Workflows.
   */
  readonly parentsOf?: ((location: TabLocation) => readonly TabLocation[]) | undefined;
  /** Opens Settings: the window's `openSettings`. Without it, the list has no Settings row. */
  readonly onSettings?: (() => void) | undefined;
  /** The Help menu's entries, from `helpMenuEntries`. Without any, the list has no Help row. */
  readonly help?: readonly MenuEntry[] | undefined;
  /**
   * When the divider above Help and Settings shows: `always`, the default, or `below-places`, only
   * while a place is listed above it. A list column draws its own line above these rows, so with
   * no place between the two the list's divider would show twice.
   */
  readonly divider?: "always" | "below-places" | undefined;
}

/**
 * The sidebar's places (component specs 24.4, UX 1.3): a `nav` named "Places" with one link per
 * place the features added, in the fixed order. Where you are shows the filled icon in `accent`
 * on the halo tint, and is `aria-current="page"`; the others show the outline in `fg-muted`. A
 * signal shows after the name: a count, or the still running dot, and a screen reader hears it
 * after the name ("Inbox, 3 new, 8 waiting"). A `new` signal also sets the name semibold.
 *
 * A grouped place shows under its group's heading from the shell's `placeGroupNames`, such as
 * "Team" over Spend and seats (HAL-17510 flows, Choice P1); the places of one group stay together.
 *
 * A click opens the place in the active tab and moves focus to the page's `h1`. A Ctrl-click or a
 * middle-click opens it in a new tab next to it and says so.
 *
 * Settings comes last, under a divider (`shell.sidebar-settings`). It is a button, not a link: it
 * opens the Settings dialog over the page, so it is never where you are. **Help**, when a feature
 * adds to it, sits just above Settings under the same divider and opens the Help menu
 * (`shell.help-menu`).
 *
 * @example
 * <PlacesList places={shownPlaces} tabs={workspace.tabs} announcer={shell.announcer} />
 */
export function PlacesList({
  places,
  tabs,
  announcer,
  parentsOf,
  onSettings,
  help = noHelp,
  divider = "always",
}: PlacesListProps) {
  // One `subscribe` per tab set, so React doesn't subscribe again on every render.
  const subscribe = useCallback((listener: () => void) => tabs.subscribe(listener), [tabs]);
  useSyncExternalStore(subscribe, () => tabs.state);
  const focusNewPage = usePageHeadingFocus();
  const here = placeOf(currentLocation(tabs.active), parentsOf);

  const open = (location: TabLocation, inNewTab: boolean) => {
    openLocation(tabs, announcer, location, inNewTab);
    if (!inNewTab) {
      focusNewPage();
    }
  };

  const placeLinks = (shown: readonly ShownPlace[]) => (
    <ul className="flex flex-col gap-0.5">
      {shown.map((place) => {
        const current = place.id === here;
        return (
          <li key={place.id}>
            <LocationLink
              location={{ key: place.id, title: place.label }}
              onOpen={open}
              current={current}
              className={current ? placeClasses.current : placeClasses.other}
            >
              <span className={iconClasses(current)}>
                {/* The kit names each place icon by the place's key, as `placeNames` does. */}
                <PlaceIcon name={place.id} filled={current} />
              </span>
              <span className={labelClasses(place.signal)}>{place.label}</span>
              {place.signal === undefined ? null : <Signal signal={place.signal} />}
            </LocationLink>
          </li>
        );
      })}
    </ul>
  );

  return (
    <nav aria-label="Places">
      {placeRuns(places).map((run) =>
        run.group === undefined ? (
          <div key="top">{placeLinks(run.places)}</div>
        ) : (
          <PlaceGroupSection key={run.group} group={run.group}>
            {placeLinks(run.places)}
          </PlaceGroupSection>
        ),
      )}
      {(onSettings === undefined && help.length === 0) ||
      (divider === "below-places" && places.length === 0) ? null : (
        // 1px `border`, 8px above and below (component specs 24.4).
        <hr className="my-2 border-border" />
      )}
      {help.length === 0 ? null : (
        <Menu
          entries={help}
          trigger={(props) => (
            <button {...props} type="button" className={settingsClasses}>
              <span className={iconClasses(false)}>
                <HelpIcon />
              </span>
              <span className="min-w-0 flex-1 truncate">Help</span>
            </button>
          )}
        />
      )}
      {onSettings === undefined ? null : (
        <button type="button" className={settingsClasses} onClick={onSettings}>
          <span className={iconClasses(false)}>
            <SettingsIcon />
          </span>
          <span className="min-w-0 flex-1 truncate">Settings</span>
        </button>
      )}
    </nav>
  );
}

/** No Help row: no feature added to the Help menu. */
const noHelp: readonly MenuEntry[] = [];

/** The place the user is in: an item's outermost parent, or the place itself. */
function placeOf(location: TabLocation, parentsOf: PlacesListProps["parentsOf"]): string {
  return parentsOf?.(location)[0]?.key ?? location.key;
}

/** The places in a row that share a group (or none), in the order they came. */
interface PlaceRun {
  readonly group: PlaceGroup | undefined;
  readonly places: readonly ShownPlace[];
}

/** Splits the places where the group changes; the sidebar's order already keeps a group together. */
function placeRuns(places: readonly ShownPlace[]): readonly PlaceRun[] {
  const runs: { group: PlaceGroup | undefined; places: ShownPlace[] }[] = [];
  for (const place of places) {
    const last = runs.at(-1);
    if (last !== undefined && last.group === place.group) {
      last.places.push(place);
    } else {
      runs.push({ group: place.group, places: [place] });
    }
  }
  return runs;
}

/** A group's places under its heading, which names the list for a screen reader. */
function PlaceGroupSection(props: { readonly group: PlaceGroup; readonly children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="mt-3">
      {/* Shown in capitals as the flows draw it ("TEAM"); a screen reader hears the word. */}
      <h2 id={headingId} className="px-2 pb-1 text-caption uppercase text-fg-subtle">
        {placeGroupNames[props.group]}
      </h2>
      {props.children}
    </section>
  );
}

/**
 * A place's name, semibold while its signal counts something new, as an unread row's title
 * (`shell.place-new-signal`).
 */
function labelClasses(signal: PlaceSignal | undefined): string {
  return signal?.mark === "new"
    ? "min-w-0 flex-1 truncate font-semibold"
    : "min-w-0 flex-1 truncate";
}

/** A place's signal after its name. Its words are read after the name; the mark isn't. */
function Signal({ signal }: { readonly signal: PlaceSignal }) {
  if (signal.mark !== "running") return <SignalCount signal={signal} />;
  return (
    <>
      {/* Still, never breathing (UX settled values). In forced colours it keeps its fill. */}
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-running forced-color-adjust-none forced-colors:bg-[CanvasText]"
      />
      <span className="sr-only">, {signal.spoken}</span>
    </>
  );
}

// A 32px row with the 20px icon, 8px between icon and name (kit README, component specs 24.4).
const placeBase =
  "flex h-control-md min-w-0 items-center gap-2 rounded-sm px-2 text-body focus-ring-inset";

const placeClasses = {
  // In forced colours the tint is gone, so a 2px `Highlight` bar at the start marks where you are.
  current: [
    placeBase,
    // The sidebar sits on the halo (`kit.framed-sidebar`), so the tint takes a light wash under it.
    "bg-place-current text-fg",
    "forced-colors:border-s-2 forced-colors:border-[Highlight]",
  ].join(" "),
  other: [placeBase, "text-fg-muted hover:bg-surface-muted hover:text-fg"].join(" "),
} as const;

// A place's row as a button: the full width, its name at the start.
const settingsClasses = `${placeClasses.other} w-full text-start`;

function iconClasses(current: boolean): string {
  const colour = current ? "text-accent forced-colors:text-[CanvasText]" : "text-fg-muted";
  return `size-icon-md shrink-0 *:size-full ${colour}`;
}
