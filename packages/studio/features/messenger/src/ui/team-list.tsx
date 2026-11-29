import type { MessagingAgent, MessagingId } from "@halonicjs/ports";
import { Avatar, agentTint, PlainList, PlainRow } from "@halonicjs/studio-kit";
import type { ConversationRow } from "../messenger.ts";
import { messengerWords } from "../messenger-words.ts";
import { type TeamMember, teamOf } from "../team.ts";
import { type AgentPictures, agentPicture } from "./agent-pictures.ts";

/** The props of {@link TeamList}. */
export interface TeamListProps {
  /** Whether the list shows the Team at all: only in the Studio window's list column. */
  readonly shown: boolean;
  /** The chats the list shows, whose sources' agents are the Team; undefined until read. */
  readonly rows: readonly ConversationRow[] | undefined;
  /** A chat search is open: the list shows only what it found, so the Team waits until it closes. */
  readonly searching: boolean;
  /** The list holds more than one source, so each row names its agent's, as a chat's row does. */
  readonly named: boolean;
  readonly pictures: AgentPictures;
  /** Opens a member's chat, as a chat's row does. */
  readonly onSelect: (conversation: MessagingId) => void;
}

/**
 * The Team in the Messenger's list, below the chats (`messenger.team-list`, HAL-20673 rail flows,
 * line 2a): one row per agent with what it is doing, which opens the agent's chat. An agent with
 * no chat in the list yet still shows, with nothing to open. Nothing shows while no source lists
 * an agent, or while a chat search is open.
 */
export function TeamList({ shown, rows, searching, named, pictures, onSelect }: TeamListProps) {
  if (!shown || rows === undefined || searching) return null;
  const team = teamOf(rows);
  if (team.length === 0) return null;
  return (
    <div data-messenger-team="" className="mt-2 flex flex-col border-t border-border pt-2 pb-2">
      <h3 className="px-3 pb-1 text-small text-fg-muted">{messengerWords.team}</h3>
      <PlainList label={messengerWords.team}>
        {team.map((member) => (
          <MemberRow
            key={`${member.agent.source} ${member.agent.id}`}
            member={member}
            named={named}
            pictures={pictures}
            onSelect={onSelect}
          />
        ))}
      </PlainList>
    </div>
  );
}

/** A member's row: its picture, its name and what it is doing; a button when it has a chat. */
function MemberRow({
  member,
  named,
  pictures,
  onSelect,
}: {
  readonly member: TeamMember;
  readonly named: boolean;
  readonly pictures: AgentPictures;
  readonly onSelect: (conversation: MessagingId) => void;
}) {
  const { agent, chat } = member;
  const picture = <MemberPicture agent={agent} pictures={pictures} />;
  const status = messengerWords.activity[agent.activity];
  const source = named ? member.sourceLabel : undefined;
  if (chat !== undefined) {
    return (
      <PlainRow
        id={`team ${chat}`}
        picture={picture}
        title={agent.name}
        afterTitle={source}
        line={status}
        onSelect={() => onSelect(chat)}
      />
    );
  }
  // No chat to open: the same row's look, with nothing to press.
  return (
    <li data-team-member="" className="flex h-row items-center gap-3 px-3 py-1.5">
      {picture}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="min-w-0 truncate text-reading">
          <bdi>{agent.name}</bdi>
          {source === undefined ? null : (
            <span className="text-small text-fg-muted"> · {source}</span>
          )}
        </span>
        <span className="min-w-0 truncate text-body text-fg-muted">{status}</span>
      </span>
    </li>
  );
}

/** The agent's picture, or its initial on its tint, as its chat's row shows it. */
function MemberPicture({
  agent,
  pictures,
}: {
  readonly agent: MessagingAgent;
  readonly pictures: AgentPictures;
}) {
  return (
    <Avatar
      name={agent.name}
      picture={agentPicture(pictures, agent)}
      tint={agentTint(agent.id)}
      size="sidebar"
    />
  );
}
