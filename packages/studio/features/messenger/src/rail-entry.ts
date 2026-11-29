import { phonePlaceTops, type RailEntryContribution } from "@halonicjs/studio-shell";

/**
 * Messenger's entry in the icon rail (`messenger.rail-entry`): it shows while the folder has items,
 * together with Library, Inbox and Runs, and opens Messenger's page in the Studio window.
 */
export const messengerRailEntry: RailEntryContribution = {
  id: "messenger",
  label: "Messenger",
  icon: "messenger",
  order: 30,
  // Team's places are Messenger's list (HAL-20673 rail flows, line 2a).
  holds: ["messenger", "overview", "team"],
  // The page the phone's Messenger tab reads, so the tab shows too (`shell.phone-bars`).
  opens: phonePlaceTops.messenger.key,
  // Messenger is no sidebar place, so the entry brings its page (`shell.rail-entry-page`). From
  // 900px the window draws the chats in its one list column, and the page is the chat alone.
  page: {
    view: "MessengerTabPage",
    load: () => import("./ui/messenger-page.tsx"),
    listColumn: { view: "MessengerListColumn", load: () => import("./ui/messenger-list.tsx") },
  },
  shows: (facts) => facts.hasItems,
};
