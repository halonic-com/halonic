import type { CommandSpec, ListChange, ListPage, ListRange, PreferenceStore } from "@halonicjs/app";
import { preferenceStoreKey } from "@halonicjs/app";
import type { Conversation, MessagingId } from "@halonicjs/ports";
import { AgentMessagingService } from "@halonicjs/studio-services";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { fakeService, HeadlessApp } from "@halonicjs/testing-headless-app";
import { ChatPinsService, MessengerListsService, MessengerService } from "../api.ts";
import type { PinnedChat } from "../chat-pins.ts";
import { messengerFeature } from "../feature.ts";
import type { DraftOutcome } from "../messenger.ts";
import type { ListedRow } from "../messenger-lists.ts";

type MessengerCommands = {
  "messenger.send": CommandSpec<{ conversation: MessagingId; text: string }, DraftOutcome>;
  "messenger.mark-read": CommandSpec<{ conversation: MessagingId }, { unread: number }>;
  "messenger.pin": CommandSpec<{ conversation: MessagingId }, readonly PinnedChat[]>;
  "messenger.rows": CommandSpec<ListRange, ListPage<ListedRow>>;
};
type MessengerEvents = { "messenger.rows-changed": ListChange<ListedRow> };

/** The Messenger booted headless on a fake `AgentMessaging`, with its chats and a way to stop. */
export interface BootedMessenger {
  readonly app: HeadlessApp<MessengerCommands, MessengerEvents>;
  readonly messaging: FakeAgentMessaging;
  /** Chief's, Mara's and Iris's chats, the newest first; Chief wrote last in his. */
  readonly chats: readonly Conversation[];
  readonly preferences: PreferenceStore;
  /** Stops hearing changes and closes the app. */
  stop(): Promise<void>;
}

/**
 * Boots the Messenger feature with no screens on an in-memory `AgentMessaging` with three chats
 * and on in-memory preferences. Until the app registers a feature's commands from `feature.ts`,
 * this bridges the Messenger's services to the app's command and event buses itself.
 */
export function bootMessenger(): BootedMessenger {
  // Each write a minute after the last, so the newest chat is plain.
  let minutes = 0;
  const messaging = new FakeAgentMessaging({
    now: () => new Date(Date.UTC(2026, 10, 30, 9, minutes++)),
  });
  const acme = messaging.addSource({ label: "Paperclip · Acme" });
  const iris = messaging.addConversation(messaging.addAgent(acme.id, { name: "Iris" }).id);
  const mara = messaging.addConversation(messaging.addAgent(acme.id, { name: "Mara" }).id);
  const chief = messaging.addConversation(messaging.addAgent(acme.id, { name: "Chief" }).id);
  messaging.addMessage(chief.id, { body: "The logo is ready." });
  const preferences = memoryPreferences();

  const app = HeadlessApp.boot<MessengerCommands, MessengerEvents>({
    features: [messengerFeature],
    fakes: [
      fakeService(AgentMessagingService, messaging),
      fakeService(preferenceStoreKey, preferences),
    ],
  });
  const messenger = app.service(MessengerService);
  const lists = app.service(MessengerListsService);
  const pins = app.service(ChatPinsService);
  const rowOf = async (conversation: MessagingId) => {
    const rows = await messenger.rows();
    const row = rows.find((each) => each.conversation.id === conversation);
    if (row === undefined) throw new Error(`No chat has the id ${conversation}.`);
    return { row, rows };
  };
  app.commands.register("messenger.send", async ({ conversation, text }) => {
    messenger.setDraft(conversation, text);
    return messenger.sendDraft(conversation, (await rowOf(conversation)).row);
  });
  app.commands.register("messenger.mark-read", async ({ conversation }) => {
    const { row } = await rowOf(conversation);
    messenger.markRead(row);
    return { unread: messenger.unreadCount(row) };
  });
  app.commands.register("messenger.pin", async ({ conversation }) => {
    const { row, rows } = await rowOf(conversation);
    pins.toggle(row, rows, await messenger.sourceIds());
    return pins.snapshot();
  });
  app.commands.register("messenger.rows", (range) => lists.rows("all", range));
  const stopWatching = lists.watchRows("all", (change) =>
    app.events.emit("messenger.rows-changed", change),
  );
  return {
    app,
    messaging,
    chats: [chief, mara, iris],
    preferences,
    stop: () => {
      stopWatching();
      return app.close();
    },
  };
}

/** Preferences kept in memory, as one window's. */
function memoryPreferences(): PreferenceStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
    subscribe: () => () => undefined,
  };
}

/**
 * Sends a message, marks a chat read, pins a chat and reads one range of the list on a booted
 * Messenger. The headless test runs it in a fresh Node to list the modules it loads.
 */
export async function run(): Promise<void> {
  const { app, chats, stop } = bootMessenger();
  const [chief, mara] = chats;
  try {
    if (chief === undefined || mara === undefined) return;
    await app.send("messenger.send", { conversation: mara.id, text: "On it" });
    await app.send("messenger.mark-read", { conversation: chief.id });
    await app.send("messenger.pin", { conversation: chief.id });
    await app.send("messenger.rows", { from: "index", start: 1, count: 1 });
  } finally {
    await stop();
  }
}
