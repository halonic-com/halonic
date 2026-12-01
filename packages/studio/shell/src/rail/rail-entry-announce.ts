import { useEffect, useRef } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import type { RailEntry } from "../points/rail.ts";

const nameList = new Intl.ListFormat("en-GB", { type: "conjunction" });

/**
 * What the announcer says when entries appear in the rail (HAL-20673 rail flows, line 10): their
 * names in rail order, "Library, Messenger, Inbox and Runs are now in the sidebar."
 */
export function railArrivalWords(names: readonly string[]): string {
  const verb = names.length === 1 ? "is" : "are";
  return `${nameList.format(names)} ${verb} now in the sidebar.`;
}

/**
 * Says which entries appeared in the rail after its first draw (`shell.rail-entry-announce`), so a
 * screen reader user learns the rail grew, as when the folder's first item brings Library,
 * Messenger, Inbox and Runs at once. The entries of the first draw are not announced, nor an entry
 * that leaves.
 */
export function useRailEntryAnnouncement(
  entries: readonly RailEntry[],
  announcer: Announcer | undefined,
): void {
  // Undefined until the first draw, which only records what the rail shows.
  const shownBefore = useRef<ReadonlySet<string> | undefined>(undefined);
  useEffect(() => {
    const before = shownBefore.current;
    shownBefore.current = new Set(entries.map((entry) => entry.id));
    if (before === undefined || announcer === undefined) return;
    const arrived = entries.filter((entry) => !before.has(entry.id));
    if (arrived.length === 0) return;
    announcer.announce(railArrivalWords(arrived.map((entry) => entry.label)));
  }, [entries, announcer]);
}
