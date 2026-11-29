import type { MessagingAgent, MessagingId } from "@halonicjs/ports";
import { PictureStore, type Pictures, usePicturesFrom } from "@halonicjs/studio-kit";
import { isChannel, pictureMembers } from "../channel.ts";
import { chatAgent } from "../chat-name.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";

/** Each chat agent's decoded picture, by its avatar ID. */
export type AgentPictures = Pictures;

/** The picture of `row`'s chat agent, if it has one and it was read; a channel has none. */
export function pictureOf(pictures: AgentPictures, row: ConversationRow): ImageBitmap | undefined {
  return agentPicture(pictures, chatAgent(row));
}

/** The picture of `agent`, if it has one and it was read. */
export function agentPicture(
  pictures: AgentPictures,
  agent: MessagingAgent | undefined,
): ImageBitmap | undefined {
  const avatar = agent?.avatar;
  return avatar === undefined ? undefined : pictures.get(avatar);
}

/**
 * The picture of the agent with ID `agent`, for who asks in Needs you, also in a channel
 * (`messenger.needs-you`): found among `rows`' agents. None when no row lists the agent, it has no
 * picture, or its picture wasn't read, since only the pictures a row shows are read.
 */
export function pictureOfAgent(
  pictures: AgentPictures,
  rows: readonly ConversationRow[],
  agent: MessagingId,
): ImageBitmap | undefined {
  for (const row of rows) {
    const found = [...row.agents, ...row.sourceAgents].find((each) => each.id === agent);
    if (found?.avatar !== undefined) return pictures.get(found.avatar);
  }
  return undefined;
}

/** The agents a row's picture shows: a chat's agent, or the two members of a channel's picture. */
function shownAgents(row: ConversationRow): readonly MessagingAgent[] {
  if (!isChannel(row)) {
    const agent = chatAgent(row);
    return agent === undefined ? [] : [agent];
  }
  const members = pictureMembers(row);
  if (members === undefined) return [];
  return members.behind === undefined ? [members.front] : [members.front, members.behind];
}

/** Each Messenger's pictures, one store for all its views. */
const stores = new WeakMap<Messenger, PictureStore>();

/** The store of `messenger`'s pictures; made the first time it's asked for. */
function picturesOf(messenger: Messenger): PictureStore {
  const known = stores.get(messenger);
  if (known !== undefined) return known;
  const made = new PictureStore((avatar) => messenger.readAttachment(avatar));
  stores.set(messenger, made);
  return made;
}

/**
 * Reads each chat agent's picture, and those of the two members a channel's picture shows
 * (`messenger.channel-picture`), once while the Messenger is open (`messenger.agent-pictures`),
 * through the kit's `PictureStore`: one that was refused or didn't decode keeps its initial until
 * the Messenger opens again. The Messenger's views share one store, so the list in the window's
 * list column keeps its pictures while its page goes and comes back (`messenger.framed-list`), and
 * nothing is read twice. The pictures are closed when the Messenger closes: once its last view
 * has gone.
 */
export function useAgentPictures(
  messenger: Messenger,
  rows: readonly ConversationRow[],
): AgentPictures {
  return usePicturesFrom(
    picturesOf(messenger),
    rows.flatMap((row) => shownAgents(row).flatMap((agent) => agent.avatar ?? [])),
  );
}
