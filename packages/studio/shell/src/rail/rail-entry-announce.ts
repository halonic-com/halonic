import { useEffect, useRef } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import type { RailEntry, ShownRailEntryId } from "../points/rail.ts";

const nameList = new Intl.ListFormat("en-GB", { type: "conjunction" });

/**
 * What the announcer says when entries appear in the rail (HAL-20673 rail flows, line 10): their
 * names in rail order, "Library, Messenger, Inbox and Runs are now in the sidebar."
 */
export function railArrivalWords(names: readonly string[]): string {
  const verb = names.length === 1 ? "is" : "are";
  return `${nameList.format(names)} ${verb} now in the sidebar.`;
}

/** What {@link useRailEntryAnnouncement} reads besides the entries the rail shows. */
export interface RailArrivalOptions {
  readonly announcer: Announcer | undefined;
  /**
   * The entries whose rule holds for the folder's facts. An entry the rail shows only because the
   * active tab is in it isn't named: the folder didn't change. Left out, every shown entry counts.
   */
  readonly byRule?: ReadonlySet<ShownRailEntryId> | undefined;
  /**
   * Whether the folder's facts had their first full reading (`FolderFactsSource.settled`). Until
   * then the rail records what it shows without naming anything. Left out, they had.
   */
  readonly settled?: boolean | undefined;
}

/**
 * Says which entries appeared in the rail after its first draw (`shell.rail-entry-announce`), so a
 * screen reader user learns the rail grew, as when a code folder made inside the folder brings
 * Code. The entries of the first draw are not announced, nor those the facts' first full reading
 * brings, nor an entry that leaves.
 */
export function useRailEntryAnnouncement(
  entries: readonly RailEntry[],
  options: RailArrivalOptions,
): void {
  const { announcer, byRule } = options;
  const settled = options.settled !== false;
  // Undefined until the first settled draw, which only records what the rail shows.
  const shownBefore = useRef<ReadonlySet<string> | undefined>(undefined);
  useEffect(() => {
    const before = shownBefore.current;
    shownBefore.current = settled ? new Set(entries.map((entry) => entry.id)) : undefined;
    if (before === undefined || announcer === undefined) return;
    const arrived = entries.filter(
      (entry) => !before.has(entry.id) && (byRule === undefined || byRule.has(entry.id)),
    );
    if (arrived.length === 0) return;
    announcer.announce(railArrivalWords(arrived.map((entry) => entry.label)));
  }, [entries, announcer, byRule, settled]);
}
