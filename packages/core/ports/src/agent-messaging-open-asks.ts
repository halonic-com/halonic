import type { Conversation, InboxItem, Message, MessagingId } from "./agent-messaging.ts";

/**
 * A question an agent put to the person in a conversation that still waits: a work line under
 * one of its messages that asks the person, and the open inbox item of the same work
 * (requirement `ports.agent-messaging-open-asks`).
 */
export interface OpenAsk {
  conversation: MessagingId;
  /** The conversation's source, which is also the item's. */
  source: MessagingId;
  /** The agent who asks: the work line's agent. */
  agent: MessagingId;
  /** The open inbox item that holds the question. */
  item: MessagingId;
  /** When the item was asked: its `createdAt`. Lists are oldest first by this. */
  askedAt: string;
}

/** The {@link AgentMessaging} call that lists open asks, added in version 8. */
export interface AgentMessagingOpenAsks {
  /**
   * The open asks of the sources' conversations, oldest item first, in one call: an app finds a
   * channel's waiting questions without reading each channel's messages. A source whose work
   * lines never ask the person lists none and reads nothing for it.
   */
  listOpenAsks(): Promise<readonly OpenAsk[]>;
}

/**
 * The open asks in `messages` of `conversations`, matched against `items`, oldest item first: for
 * a source that holds messages and items, such as the fake. An item of another source than the
 * conversation's, or one no longer open, is no ask.
 *
 * @example
 * const asks = openAsksOf(conversations, messages, await messaging.listInboxItems());
 */
export function openAsksOf(
  conversations: readonly Conversation[],
  messages: readonly Message[],
  items: readonly InboxItem[],
): OpenAsk[] {
  const asking = new Map<MessagingId, { conversation: Conversation; agent: MessagingId }>();
  for (const message of messages) {
    const conversation = conversations.find((each) => each.id === message.conversation);
    if (conversation === undefined) continue;
    for (const share of message.work ?? []) {
      if (share.state !== "asks-you" || share.work === undefined) continue;
      asking.set(share.work, { conversation, agent: share.agent });
    }
  }
  return items
    .filter((item) => item.state.kind === "open")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .flatMap((item) => {
      const ask = item.work === undefined ? undefined : asking.get(item.work);
      if (ask === undefined || ask.conversation.source !== item.source) return [];
      const { conversation, agent } = ask;
      const { id, source } = conversation;
      return [{ conversation: id, source, agent, item: item.id, askedAt: item.createdAt }];
    });
}
