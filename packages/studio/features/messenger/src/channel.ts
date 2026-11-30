import type { MessagingAgent, MessagingId } from "@halonicjs/ports";
import { channelWords } from "./channel-words.ts";
import type { ConversationRow } from "./messenger.ts";

/**
 * A channel's rules that don't need the port: who the box sends to, the `@` picker, and the work
 * lines under the person's messages (requirements `messenger.channel-authority` and
 * `messenger.channel-messages`). Who a message goes to comes only from the person's picks, never
 * from its text: a typed `@Liam` that wasn't picked stays text and names nobody. The work lines
 * are in `channel-work-lines.ts`, apart from the rest: they read the kit's clock, which loads React.
 */

/** Whether a conversation is a channel: several agents, one of them its lead. */
export function isChannel(row: ConversationRow): boolean {
  return row.conversation.members !== undefined;
}

/** The channel's lead, or a direct chat's agent; none once that agent left the source. */
export function leadOf(row: ConversationRow): MessagingAgent | undefined {
  return row.agents.find((agent) => agent.id === row.conversation.agent);
}

/** The two members a channel's picture shows: one in front, one behind it. */
export interface PictureMembers {
  readonly front: MessagingAgent;
  /** None while the channel lists only one member. */
  readonly behind: MessagingAgent | undefined;
}

/**
 * Who a channel's picture shows (`messenger.channel-picture`): its lead in front and one more
 * member behind, the first other one the source lists; the first member in front once the lead
 * left. None while the source lists no member.
 */
export function pictureMembers(row: ConversationRow): PictureMembers | undefined {
  const lead = leadOf(row);
  const others = row.agents.filter((agent) => agent.id !== lead?.id);
  const front = lead ?? others[0];
  if (front === undefined) return undefined;
  return { front, behind: others.find((agent) => agent.id !== front.id) };
}

/**
 * An agent's name as its source lists it, member of the channel or not; none when the source no
 * longer lists it. Never a name a message carries (requirement `messenger.author-from-source`).
 */
export function agentName(row: ConversationRow, id: MessagingId): string | undefined {
  return row.sourceAgents.find((agent) => agent.id === id)?.name;
}

/**
 * An agent's name as its source lists it, or else that it is gone: "No longer in" and the source's
 * label, or "No longer listed" when the source itself is gone too.
 */
export function memberName(row: ConversationRow, id: MessagingId): string {
  const name = agentName(row, id);
  if (name !== undefined) return name;
  return row.source === undefined
    ? channelWords.authorGoneNoSource
    : channelWords.authorGone(row.source.label);
}

/** What the To line says, and whether Send may send to it (flow I, K2). */
export interface ToLine {
  readonly text: string;
  /** Why Send waits: a channel without a lead, and nobody named. */
  readonly waits?: string;
}

/** The To line for the agents the person named: those, or else the lead. */
export function toLine(row: ConversationRow, named: readonly MessagingId[]): ToLine {
  const names = named.flatMap((id) => agentName(row, id) ?? []);
  if (names.length > 0) return { text: channelWords.to(names) };
  const lead = leadOf(row);
  if (lead === undefined) return { text: channelWords.toNobody, waits: channelWords.noLead };
  return { text: channelWords.toLead(lead.name) };
}

const typedName = /(?:^|\s)@([^\s@]*)$/u;

/** The name being typed after an `@` at the end of the box, or none: the picker is closed. */
export function pickerQuery(draft: string): string | undefined {
  return typedName.exec(draft)?.[1];
}

/** The box's text with the `@` and the name being typed taken off, once the person picked one. */
export function withoutQuery(draft: string): string {
  return draft.replace(/@[^\s@]*$/u, "");
}

/** The members the picker offers for `query`: not named yet, whose name holds it. */
export function pickable(
  row: ConversationRow,
  query: string,
  named: readonly MessagingId[],
): readonly MessagingAgent[] {
  const wanted = query.toLowerCase();
  return row.agents.filter(
    (agent) => !named.includes(agent.id) && agent.name.toLowerCase().includes(wanted),
  );
}

/** A channel row's size: "3 agents", counting members its source no longer lists too. */
export function channelSize(row: ConversationRow): string {
  return channelWords.row.size((row.conversation.members ?? []).length);
}

/** "2 working · Elena, Liam" or "1 working · Elena" while members are working; else nothing. */
export function workingMembers(row: ConversationRow): string | undefined {
  const working = row.agents.filter((agent) => agent.activity === "working");
  if (working.length === 0) return undefined;
  return channelWords.row.working(working.map((agent) => agent.name));
}

/** The source's agent whose name holds `query` but who isn't a member, for the picker's **Add**. */
export function outsider(row: ConversationRow, query: string): MessagingAgent | undefined {
  const wanted = query.toLowerCase();
  if (wanted === "") return undefined;
  const members = row.conversation.members ?? [row.conversation.agent];
  return row.sourceAgents.find(
    (agent) => !members.includes(agent.id) && agent.name.toLowerCase().includes(wanted),
  );
}
