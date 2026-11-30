import type { HomeSection } from "../points/home.ts";
import type { RailEntriesNow, RailEntryId } from "../points/rail.ts";

/**
 * The rail entry each of Home's sections comes from (HAL-20673 rail flows, line 27): Needs you
 * with Inbox, Recent runs and Spend with Runs. A section not named here, such as Get set up,
 * comes from no entry and always shows.
 */
const sectionEntries: Readonly<Partial<Record<HomeSection, RailEntryId>>> = {
  "needs-you": "inbox",
  "recent-runs": "runs",
  spend: "runs",
};

/**
 * Home's cards for a folder with this rail (`shell.home-sections`): a card whose section comes
 * from a rail entry is left out while that entry's rule hides it, so Home never offers what the
 * rail hides. An entry no feature added has no rule to hide it, so its section stays, as a place
 * no entry holds stays in the list column. Without `rail`, as where no window gives one, every
 * card stays.
 *
 * @example
 * cardsTheRailShows(contributions.home.cards(), { shown: rail.shown(facts), every });
 */
export function cardsTheRailShows<Card extends { readonly id: HomeSection }>(
  cards: readonly Card[],
  rail: RailEntriesNow | undefined,
): readonly Card[] {
  if (rail === undefined) return cards;
  const shown = new Set<string>(rail.shown.map((entry) => entry.id));
  const hidden = new Set<string>(
    rail.every.filter((entry) => !shown.has(entry.id)).map((entry) => entry.id),
  );
  return cards.filter((card) => {
    const entry = sectionEntries[card.id];
    return entry === undefined || !hidden.has(entry);
  });
}
