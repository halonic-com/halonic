import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import type { HomeSection } from "../points/home.ts";
import { homeRailEntry, type RailEntry, settingsRailEntry } from "../points/rail.ts";
import { cardsTheRailShows } from "./home-rail.ts";

const cards: readonly { readonly id: HomeSection }[] = [
  { id: "problems" },
  { id: "setup" },
  { id: "needs-you" },
  { id: "recent-runs" },
  { id: "spend" },
  { id: "cards" },
];

function entry(id: RailEntry["id"]): RailEntry {
  return { id, label: id, icon: id, order: 10, holds: [id], opens: id, shows: () => true };
}

/** Inbox and Runs, as the features add them, whatever the open folder shows. */
const every = [homeRailEntry, entry("inbox"), entry("runs"), settingsRailEntry];

function sections(shown: readonly RailEntry[] | undefined, added: readonly RailEntry[] = every) {
  const rail = shown === undefined ? undefined : { shown, every: added };
  return cardsTheRailShows(cards, rail).map((card) => card.id);
}

// HAL-20673 rail flows, line 27: a Home section shows only while its rail entry shows.
verifies("shell.home-sections", () => {
  it("shows Needs you only while the rail shows Inbox", () => {
    expect(sections([homeRailEntry, entry("inbox"), settingsRailEntry])).toEqual([
      "problems",
      "setup",
      "needs-you",
      "cards",
    ]);
  });

  it("shows Recent runs and Spend only while the rail shows Runs", () => {
    expect(sections([homeRailEntry, entry("runs"), settingsRailEntry])).toEqual([
      "problems",
      "setup",
      "recent-runs",
      "spend",
      "cards",
    ]);
  });

  it("keeps the sections that come from no entry for a folder whose rail shows Home alone", () => {
    expect(sections([homeRailEntry, settingsRailEntry])).toEqual(["problems", "setup", "cards"]);
  });

  it("keeps a section whose entry no feature added, as no rule hides it", () => {
    const shown = [homeRailEntry, settingsRailEntry];

    expect(sections(shown, shown)).toEqual(cards.map((card) => card.id));
  });

  it("shows every section where no window gives the rail", () => {
    expect(sections(undefined)).toEqual(cards.map((card) => card.id));
  });
});
