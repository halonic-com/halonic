import type { MessagingAgent, MessagingId } from "@halonicjs/ports";
import { isChannel } from "./channel.ts";
import type { ConversationRow } from "./messenger.ts";

/** One agent of the Team in the Messenger's list, with its chat when the list has one. */
export interface TeamMember {
  readonly agent: MessagingAgent;
  /** The agent's own chat, which its row opens; none while the list holds no chat with it. */
  readonly chat: MessagingId | undefined;
  /** The label of the agent's source, which its row names while the list holds two sources. */
  readonly sourceLabel: string | undefined;
}

/**
 * The Team the Messenger's list shows (`messenger.team-list`): every agent the listed chats'
 * sources know, each once, by name. A channel's members count too, so an agent shows while the
 * person has no chat of its own with it yet.
 */
export function teamOf(rows: readonly ConversationRow[]): readonly TeamMember[] {
  const agents = new Map<string, MessagingAgent>();
  for (const row of rows) {
    for (const agent of [...row.agents, ...row.sourceAgents]) {
      agents.set(memberKey(agent), agent);
    }
  }
  const chats = new Map<string, MessagingId>();
  const sourceLabels = new Map<MessagingId, string>();
  for (const row of rows) {
    if (row.source !== undefined) sourceLabels.set(row.conversation.source, row.source.label);
    if (isChannel(row)) continue;
    const { agent, source } = row.conversation;
    const key = memberKey({ id: agent, source });
    if (!chats.has(key)) chats.set(key, row.conversation.id);
  }
  return [...agents.values()]
    .sort((first, second) => first.name.localeCompare(second.name))
    .map((agent) => ({
      agent,
      chat: chats.get(memberKey(agent)),
      sourceLabel: sourceLabels.get(agent.source),
    }));
}

/** An agent's ID is its source's own, so two sources may hold the same one. */
function memberKey({ id, source }: Pick<MessagingAgent, "id" | "source">): string {
  return JSON.stringify([source, id]);
}
