import type { UiOnlyMembers } from "@halonicjs/testing-headless-app";
import { typeTest } from "@halonicjs/testing-spec";
import { describe, expectTypeOf } from "vitest";
import type { ChatPinBoard } from "./chat-pin-board.ts";
import type { Messenger } from "./messenger.ts";
import type { MessengerLists } from "./messenger-lists.ts";

// The Messenger's domain stores hold no UI-only state: that is `MessengerViewState`'s (HAL-21571).
// Drafts, picked agents and draft files stay in the Messenger: they are what gets sent. Each
// store's members are pinned, so a new one shows in this file's diff for review.
describe("the Messenger's domain stores", () => {
  typeTest("Messenger holds its chats and drafts, and nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<Messenger>>().toEqualTypeOf<never>();
    expectTypeOf<keyof Messenger>().toEqualTypeOf<
      | "quickActions"
      | "channels"
      | "files"
      | "now"
      | "activity"
      | "reactions"
      | "rows"
      | "work"
      | "markSeen"
      | "markRead"
      | "markUnread"
      | "unread"
      | "canMarkUnread"
      | "unreadCount"
      | "askAgain"
      | "sourceIds"
      | "messages"
      | "draft"
      | "setDraft"
      | "named"
      | "setNamed"
      | "findChats"
      | "needsYou"
      | "inboxItems"
      | "questions"
      | "sendDraft"
      | "sendText"
      | "readAttachment"
      | "watch"
    >();
  });

  typeTest("MessengerLists and the pins hold nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<MessengerLists>>().toEqualTypeOf<never>();
    expectTypeOf<keyof MessengerLists>().toEqualTypeOf<"rows" | "messages" | "watchRows">();
    expectTypeOf<UiOnlyMembers<ChatPinBoard>>().toEqualTypeOf<never>();
    expectTypeOf<keyof ChatPinBoard>().toEqualTypeOf<
      "snapshot" | "subscribe" | "isPinned" | "toggle" | "reload"
    >();
  });
});
