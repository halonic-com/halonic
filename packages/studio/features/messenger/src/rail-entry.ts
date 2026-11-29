import type { RailEntryContribution } from "@halonicjs/studio-shell";

/**
 * Messenger's entry in the icon rail (`messenger.rail-entry`): it shows while the folder has items,
 * together with Library, Inbox and Runs.
 */
export const messengerRailEntry: RailEntryContribution = {
  id: "messenger",
  label: "Messenger",
  icon: "messenger",
  order: 30,
  // Team's places are Messenger's list (HAL-20673 rail flows, line 2a).
  holds: ["messenger", "overview", "team"],
  // Messenger's page inside the Studio window comes later (HAL-21389); until then the entry
  // opens nothing. When it does, it has to be `phonePlaceTops.messenger.key`, the page the
  // phone's Messenger tab reads (`messenger.rail-entry`).
  opens: undefined,
  shows: (facts) => facts.hasItems,
};
