import type { InboxItem as AgentItem, MessagingAuthor } from "@halonicjs/ports";
import { type ListRow, StatusChip } from "@halonicjs/studio-kit";
import { authorName } from "../agent/agent-item-text.ts";

/**
 * The line of a sent-back item's row (`inbox.sent-back-row`): "Waiting on Ada", with whoever
 * asked, since it is their turn; "Waiting on the agent" when the source names no one.
 */
export function waitingOnLine(from: MessagingAuthor): string {
  const name = from.kind === "me" ? "" : authorName(from).trim();
  return name === "" ? "Waiting on the agent" : `Waiting on ${name}`;
}

/**
 * The row of an item its answer sent back to whoever asked (`inbox.sent-back-row`): it stays in
 * the list, its title muted as a row that ended, its line who it waits on. Unlike a row that
 * ended it opens its card, which is answered and offers nothing.
 */
export function sentBackRow(row: ListRow, item: AgentItem): ListRow {
  const { avatar, id, title } = row;
  return {
    avatar,
    id,
    title,
    meta: <StatusChip tone="neutral">{waitingOnLine(item.from)}</StatusChip>,
    muted: true,
    wrapTitle: true,
  };
}
