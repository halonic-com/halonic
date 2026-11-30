import type { Conversation, MessagingId } from "@halonicjs/ports";
import type { MessagingOutcome } from "./messaging-client.ts";
import { sendLine } from "./phone-messenger-words.ts";

/** What the drafts send through: the messaging client's send. */
export interface DraftMessaging {
  readonly send: (
    conversation: Conversation,
    text: string,
    to: readonly MessagingId[],
  ) => Promise<MessagingOutcome<unknown>>;
}

/** A chat's box as it was left, and its send: the box starts from it and follows it. */
export interface ChatDraft {
  readonly text: string;
  /** The line under the box, such as why a message didn't go. */
  readonly line: string | undefined;
  /** A message is on its way: the box says "Sending…" and Send waits; the row shows no draft. */
  readonly sending: boolean;
  /** How many messages the computer took from this chat, so an open box empties when one does. */
  readonly sent: number;
}

/** A chat's box before anything was left in it. */
export const noDraft: ChatDraft = { text: "", line: undefined, sending: false, sent: 0 };

/** Each chat's draft, by its id; a chat nobody typed in isn't listed. */
export type DraftsByChat = ReadonlyMap<MessagingId, ChatDraft>;

/** What the drafts send through and name, read at each send, so they follow the tab's props. */
export interface DraftSending {
  readonly messaging: DraftMessaging;
  /** The paired computer's name, for the line under the box. */
  readonly computer: string;
}

/**
 * Every chat's draft while the Messenger tab is open, and the sends that change them. The drafts
 * live in the list, not the box, so a send outlives its chat: a chat reopened while its message is
 * on its way shows "Sending…" and takes the outcome when it arrives, and a message the computer
 * took leaves no draft behind (HAL-19093 review).
 */
export class ChatDraftsStore {
  private all: DraftsByChat = new Map();
  // A second tap before the list redraws must not send twice.
  private readonly inFlight = new Set<MessagingId>();
  private readonly listeners = new Set<() => void>();
  private readonly sending: () => DraftSending;

  constructor(sending: () => DraftSending) {
    this.sending = sending;
  }

  /** Every chat's draft now; a new map after each change. */
  get drafts(): DraftsByChat {
    return this.all;
  }

  /** Calls `listener` after each change; the function it gives back stops that. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Keeps what was left in a chat's box when it closed. */
  readonly keep = (id: MessagingId, text: string): void => {
    this.change(id, (draft) => ({ ...draft, text }));
  };

  /** Sends `text` once; true when the computer took it. */
  readonly send = async (
    conversation: Conversation,
    text: string,
    to: readonly MessagingId[],
  ): Promise<boolean> => {
    const id = conversation.id;
    if (this.inFlight.has(id)) return false;
    this.inFlight.add(id);
    this.change(id, (draft) => ({ ...draft, text, line: undefined, sending: true }));
    const { messaging, computer } = this.sending();
    let outcome: MessagingOutcome<unknown>;
    try {
      outcome = await messaging.send(conversation, text, to);
    } catch {
      // A port that rejects never said what became of the message: treat it as cut off.
      outcome = { kind: "cut-off" };
    } finally {
      this.inFlight.delete(id);
    }
    const sent = outcome.kind === "done";
    const line = sendLine(outcome, computer);
    this.change(id, (draft) =>
      sent
        ? { text: "", line, sending: false, sent: draft.sent + 1 }
        : { ...draft, line, sending: false },
    );
    return sent;
  };

  private change(id: MessagingId, next: (draft: ChatDraft) => ChatDraft): void {
    this.all = new Map(this.all).set(id, next(this.all.get(id) ?? noDraft));
    for (const listener of [...this.listeners]) listener();
  }
}

/** The row's "Draft: …" texts: none for a chat whose message is on its way. */
export function draftTexts(drafts: DraftsByChat): ReadonlyMap<MessagingId, string> {
  return new Map(
    [...drafts].filter(([, draft]) => !draft.sending).map(([id, draft]) => [id, draft.text]),
  );
}
