import type { InboxItem, MessagingId, OpenAsk } from "@halonicjs/ports";
import { agentName } from "./channel.ts";
import type { ConversationRow } from "./messenger.ts";

/** A question an agent asked the person in a channel, still open: the Inbox's own item. */
export interface ChannelQuestion {
  readonly item: InboxItem;
  /** The agent's name, as the channel's source lists it. */
  readonly agent: string;
  /** The agent's ID, for its tint on the asker's avatar (`messenger.agent-avatar-tint`). */
  readonly agentId: MessagingId;
}

/**
 * The questions still waiting for the person in a channel, oldest first (flow K): the open asks
 * the source lists for the channel (`listOpenAsks`), each with its open inbox item as the Inbox
 * read it. An ask whose item the Inbox no longer holds open, or whose agent the source no longer
 * lists, counts no question (the channel's work line still shows).
 */
export function channelQuestions(
  row: ConversationRow,
  asks: readonly OpenAsk[],
  items: readonly InboxItem[],
): readonly ChannelQuestion[] {
  return asks
    .filter((ask) => ask.conversation === row.conversation.id)
    .flatMap((ask) => {
      const item = items.find((each) => each.id === ask.item && each.state.kind === "open");
      const name = agentName(row, ask.agent);
      return item === undefined || name === undefined
        ? []
        : [{ item, agent: name, agentId: ask.agent }];
    })
    .sort((a, b) => a.item.createdAt.localeCompare(b.item.createdAt));
}
