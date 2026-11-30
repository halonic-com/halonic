import { type ServiceKey, serviceKey } from "@halonicjs/app";
import type { ChatOpens } from "@halonicjs/studio-services";
import type { ChatPinBoard } from "./chat-pin-board.ts";
import type { Messenger } from "./messenger.ts";
import type { MessengerLists } from "./messenger-lists.ts";
import type { MessengerViewState } from "./messenger-view-state.ts";

export type { ChatPinBoard, PinToggle } from "./chat-pin-board.ts";
export type { PinnedChat } from "./chat-pins.ts";
export type { ConversationRow, DraftOutcome, Messenger, MessengerTab } from "./messenger.ts";
export type { ListedRow, MessengerLists } from "./messenger-lists.ts";
export type { MessengerViewState } from "./messenger-view-state.ts";
export type { ShownChat } from "./shown-chat.ts";
export type { TranscriptProps } from "./ui/transcript.tsx";

/**
 * A chat's transcript and the Messenger it reads through, loaded only when called. Only for the
 * screenshots CI takes for a reviewer (`docs/guides/e2e-screenshots.md`), which draw it from a
 * made-up `AgentMessaging`. The app never calls it: the Messenger's window shows the chat.
 */
export const loadMessengerTranscript = async () => {
  const [transcript, messenger] = await Promise.all([
    import("./ui/transcript.tsx"),
    import("./messenger.ts"),
  ]);
  return { Transcript: transcript.Transcript, Messenger: messenger.Messenger };
};

/**
 * The open workspace's {@link Messenger}. It is made the first time it's
 * asked for, from the engine's `AgentMessaging`, so a Studio without one
 * loads fine and only asking for the Messenger fails.
 */
export const MessengerService: ServiceKey<Messenger> = serviceKey<Messenger>("messenger");

/**
 * What the open workspace's Messenger page shows and was asked to show: the shown chat and a chat
 * to show again as the window reopens. Apart from `MessengerService`, which holds no page state
 * (HAL-21571).
 */
export const MessengerViewStateService: ServiceKey<MessengerViewState> =
  serviceKey<MessengerViewState>("messenger.view");

/**
 * The chats quick ask's box hands to Messenger's window; the app provides it in the desktop shell
 * (`shellChatOpens`). Without it, as in a browser, the Messenger opens no chat by itself.
 */
export const ChatOpensService: ServiceKey<ChatOpens> =
  serviceKey<ChatOpens>("messenger.chat-opens");

/**
 * The open workspace's Messenger lists, read a range at a time, with their changes by id
 * (`MessengerLists`), for a renderer that never holds a whole list.
 */
export const MessengerListsService: ServiceKey<MessengerLists> =
  serviceKey<MessengerLists>("messenger.lists");

/**
 * The chats pinned to the top of the Messenger's list on this device (`messenger.pinned-chats`),
 * the same pins the Messenger's page shows.
 */
export const ChatPinsService: ServiceKey<ChatPinBoard> = serviceKey<ChatPinBoard>("messenger.pins");
