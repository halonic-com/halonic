import { preferenceStoreKey } from "@halonicjs/app";
import {
  AgentActivityService,
  AgentMessagingService,
  MessageReactionsService,
} from "@halonicjs/studio-services";
// The React-free entry point, so the feature boots without screens.
import { defineFeature } from "@halonicjs/studio-shell/feature";
import {
  ChatOpensService,
  ChatPinsService,
  MessengerListsService,
  MessengerService,
  MessengerViewStateService,
} from "./api.ts";
import { pinBoardOf, storedIn } from "./chat-pin-board.ts";
import { StoredChatPins } from "./chat-pins.ts";
import { Messenger } from "./messenger.ts";
import { MessengerLists } from "./messenger-lists.ts";
import { MessengerViewState } from "./messenger-view-state.ts";
import { messengerWords } from "./messenger-words.ts";
import { messengerRailEntry } from "./rail-entry.ts";
import { StoredReadMarks } from "./read-marks.ts";

/**
 * The Messenger feature (requirement `messenger.conversations`). It offers
 * the open workspace's {@link Messenger} as `MessengerService`, built on the
 * engine's `AgentMessaging`; it never sees a provider's own types. Its rail
 * entry opens its page in the Studio window (`messenger.rail-entry`), and
 * Halonic Messenger, its focused app, shows the same page in a window of its own. It also offers
 * the lists a range at a time (`MessengerListsService`) and the pins (`ChatPinsService`), so the
 * Messenger runs without screens.
 */
export const messengerFeature = defineFeature({
  id: "messenger",
  title: "Messenger",
  // Wanted, not needed: until the engine serves AgentMessaging, Studio still opens. Without
  // AgentActivity the Messenger offers no activity panel. Without the shell's chat hand-overs, as in
  // a browser, quick ask opens no chat here. Without MessageReactions, messages show no reactions.
  // Without the device's preferences, read marks, pins and the activity panel's choice last for
  // this page only.
  wants: [
    AgentMessagingService,
    AgentActivityService,
    MessageReactionsService,
    ChatOpensService,
    preferenceStoreKey,
  ],
  provides: [MessengerService, MessengerViewStateService, MessengerListsService, ChatPinsService],
  register(studio) {
    studio.rail.add(messengerRailEntry);
    studio.services.provide(
      MessengerService,
      (services) =>
        new Messenger(
          services.get(AgentMessagingService),
          undefined,
          services.find(AgentActivityService),
          // On this device, shared by every window; without storage, for this page only.
          new StoredReadMarks(services.find(preferenceStoreKey) ?? null),
          services.find(MessageReactionsService),
        ),
    );
    studio.services.provide(
      MessengerViewStateService,
      (services) => new MessengerViewState(services.get(MessengerService)),
    );
    studio.services.provide(
      MessengerListsService,
      (services) => new MessengerLists(services.get(MessengerService)),
    );
    studio.services.provide(ChatPinsService, (services) => {
      const preferences = services.find(preferenceStoreKey);
      // The page's own pins share this board; without storage, they last for this app only.
      return pinBoardOf(
        preferences === undefined ? new StoredChatPins(null) : storedIn(preferences),
      );
    });
    studio.focusedApps.add({
      id: "messenger",
      title: messengerWords.title,
      view: "MessengerWindow",
      load: () => import("./ui/messenger-page.tsx"),
    });
  },
});
