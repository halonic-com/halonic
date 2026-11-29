import {
  DashedRingIcon,
  MenuIcon,
  type PhoneTab,
  PhoneTabBar,
  PlaceIcon,
  type PlaceIconName,
  placeIconNames,
} from "@halonicjs/studio-kit";
import type { PlaceSignal, ShownPlace, SidebarPlace } from "../points/frame.ts";
import type { RailEntry } from "../points/rail.ts";
import { type PhonePlace, phonePlaceTops } from "./place-stacks.ts";

/**
 * One of the bottom navigation's five items, in its order: the phone's places (component specs
 * 15.2; Messenger from the rail flows on HAL-20673, line 43).
 */
export type BottomNavigationPlace = PhonePlace;

/** Props for {@link BottomNavigation}. */
export interface BottomNavigationProps {
  /**
   * The places the features added, from `showPlace`, as the sidebar gets them. Home, Inbox and
   * Runs show only when they are among them; the rest live under More.
   */
  readonly places: readonly ShownPlace[];
  /**
   * The rail's entries the open folder shows, `contributions.rail.shown(facts, kept)`. Messenger's
   * tab shows while its entry is among them and opens Messenger's page ({@link messengerTabEntry});
   * left out, there is none.
   */
  readonly rail?: readonly RailEntry[] | undefined;
  /** The phone place the user is in: on a list under More, it's More. */
  readonly current: BottomNavigationPlace;
  /** A tap. The caller switches places, or goes to the top of the place already shown. */
  readonly onSelect: (place: BottomNavigationPlace) => void;
}

/**
 * The phone's bottom navigation (component specs 15.2, VK T2-F11): the kit's `PhoneTabBar`, a
 * `nav` named "Places" at the bottom of the screen, its items Home, Messenger, Inbox, Runs and
 * More, each with its name as text under its icon. Each is a link, so a screen reader lists it with
 * the page's links; the shell opens the place itself, so the browser never follows the address.
 *
 * Messenger is a rail entry, not a sidebar place: its tab shows only while the entry shows for the
 * open folder and opens Messenger's page, so a tab never opens an empty place.
 *
 * Where you are is `aria-current="page"`. Inbox carries its count beside the icon, inside the pill,
 * and Runs the still running dot at the icon's corner; a screen reader hears them after the name
 * ("Inbox, 3 waiting"). More carries nothing and always shows, because the workspace switcher
 * lives there.
 *
 * @example
 * <BottomNavigation places={shownPlaces} current="inbox" onSelect={switchPlace} />
 */
export function BottomNavigation({ places, rail, current, onSelect }: BottomNavigationProps) {
  return (
    <PhoneTabBar
      label="Places"
      tabs={navigationTabs(places, messengerTabEntry(rail ?? []))}
      selected={current}
      onSelect={onSelect}
    />
  );
}

/**
 * Messenger's entry among the rail's shown ones, when it opens Messenger's page on the phone
 * (`phonePlaceTops.messenger`), else `undefined`. Until the entry opens that page there is nothing
 * for the tab to show, so the bottom navigation leaves the tab out.
 *
 * @example
 * messengerTabEntry(contributions.rail.shown(facts, kept))?.label; // "Messenger", or undefined
 */
export function messengerTabEntry(rail: readonly RailEntry[]): RailEntry | undefined {
  return rail.find(
    (entry) => entry.id === "messenger" && entry.opens === phonePlaceTops.messenger.key,
  );
}

/** Home, then Messenger, Inbox and Runs as the features added them, then More, always there. */
function navigationTabs(
  places: readonly ShownPlace[],
  messenger: RailEntry | undefined,
): readonly PhoneTab<BottomNavigationPlace>[] {
  const place = (id: "home" | "inbox" | "runs") => placeTabs(places, id);
  const messengerTabs = messenger === undefined ? [] : [messengerTab(messenger)];
  return [...place("home"), ...messengerTabs, ...place("inbox"), ...place("runs"), moreTab];
}

/** A sidebar place's tab, or none while no feature added the place. */
function placeTabs(
  places: readonly ShownPlace[],
  id: SidebarPlace & BottomNavigationPlace,
): readonly PhoneTab<BottomNavigationPlace>[] {
  const place = places.find((candidate) => candidate.id === id);
  if (place === undefined) {
    return [];
  }
  return [
    {
      id,
      label: place.label,
      href: `#${id}`,
      icon: (filled) => <PlaceIcon name={id} filled={filled} />,
      ...signalOf(place.signal),
    },
  ];
}

/**
 * Messenger's tab, with the name and icon its rail entry has. An icon the kit has no drawing for
 * yet shows the dashed ring, as in the rail.
 */
function messengerTab(entry: RailEntry): PhoneTab<BottomNavigationPlace> {
  const { icon } = entry;
  return {
    id: "messenger",
    label: entry.label,
    href: "#messenger",
    icon: (filled) =>
      isPlaceIconName(icon) ? <PlaceIcon name={icon} filled={filled} /> : <DashedRingIcon />,
  };
}

function isPlaceIconName(name: string): name is PlaceIconName {
  return (placeIconNames as readonly string[]).includes(name);
}

/** A place's signal as the tab bar shows it: a count, problems after the warning mark, or the dot. */
function signalOf(signal: PlaceSignal | undefined): Pick<PhoneTab, "count" | "running"> {
  if (signal === undefined) return {};
  if (signal.mark === "running") return { running: { name: signal.spoken } };
  const tone = signal.mark === "problems" ? "attention" : "accent";
  return { count: { value: signal.value, name: signal.spoken, tone } };
}

// More is the menu's three lines in both looks (VK T2-F11); it has no filled drawing.
const moreTab: PhoneTab<BottomNavigationPlace> = {
  id: "more",
  label: "More",
  href: "#more",
  icon: () => <MenuIcon />,
};
