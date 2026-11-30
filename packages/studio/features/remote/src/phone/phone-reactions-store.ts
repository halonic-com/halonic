import {
  type MessageReaction,
  type MessagingId,
  type ReactionEmoji,
  reactionEmoji,
} from "@halonicjs/ports";
import type { MessagingOutcome } from "./messaging-client.ts";
import type { PhoneMessaging } from "./phone-messenger.tsx";
import { phoneReactionWords as words } from "./phone-reaction-words.ts";

/** Each message's reactions, by its id; a message without any isn't listed. */
export type PhoneReactionsByMessage = ReadonlyMap<MessagingId, readonly MessageReaction[]>;

/** A chat's reactions on the phone, while its computer keeps them (version 5 and on). */
export interface PhoneReactions {
  readonly byMessage: PhoneReactionsByMessage;
  /** Adds the person's own `emoji` to `message`, or takes it off when it's there. */
  readonly toggle: (message: MessagingId, emoji: ReactionEmoji) => void;
  /** The last save failed: the box's line says so until the next toggle. */
  readonly failed: boolean;
}

/** One chip under a message: an emoji, who reacted with it, and whether the person did. */
export interface PhoneReactionChip {
  readonly emoji: ReactionEmoji;
  readonly count: number;
  readonly mine: boolean;
  /** Who reacted, the person first as "You". */
  readonly names: readonly string[];
}

/** Pages of reactions read at most, so a host that always says `more` can't keep it reading. */
const maxPages = 10;

const none: PhoneReactionsByMessage = new Map();

/** What {@link PhoneReactionsStore} holds: the reactions, and whether the computer keeps any. */
export interface PhoneReactionsState {
  readonly byMessage: PhoneReactionsByMessage;
  /** False while the computer keeps none: the chat shows as before then. */
  readonly kept: boolean;
  /** The last save failed: the box's line says so until the next toggle. */
  readonly failed: boolean;
}

/**
 * The open chat's reactions (`remote.phone-reactions`), read again with its messages each time
 * `read` is called. `kept` turns false while the computer keeps none: it speaks version 4 or
 * older, or its source says `not-supported`. A read that fails keeps the reactions it had. A
 * toggle shows at once; if saving it fails, only that emoji goes back.
 */
export class PhoneReactionsStore {
  private current: PhoneReactionsState = { byMessage: none, kept: true, failed: false };
  // Counts the reads and toggles, so an answer older than the newest change never shows.
  private changes = 0;
  private readonly listeners = new Set<() => void>();
  private readonly messaging: PhoneMessaging;
  private readonly conversation: MessagingId;

  constructor(messaging: PhoneMessaging, conversation: MessagingId) {
    this.messaging = messaging;
    this.conversation = conversation;
  }

  /** The reactions now; a new object after each change. */
  get state(): PhoneReactionsState {
    return this.current;
  }

  /** Calls `listener` after each change; the function it gives back stops that. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Reads the chat's reactions again. */
  read(): void {
    this.changes += 1;
    const thisRead = this.changes;
    void readAll(this.messaging, this.conversation).then((read) => {
      if (thisRead !== this.changes) return;
      if (read.kind === "done") this.update({ byMessage: read.value });
      else if (keepsNone(read)) this.update({ kept: false });
    });
  }

  /** Adds the person's own `emoji` to `message`, or takes it off when it's there. */
  readonly toggle = (message: MessagingId, emoji: ReactionEmoji): void => {
    this.changes += 1;
    const thisChange = this.changes;
    const before = this.current.byMessage.get(message) ?? [];
    const on = !isMine(before, emoji);
    const shown = toggled(before, emoji, on, new Date().toISOString());
    this.update({ byMessage: withMessage(this.current.byMessage, message, shown), failed: false });
    // Only this emoji goes back: a later toggle of another may have saved meanwhile.
    const undo = () => {
      const all = this.current.byMessage;
      this.update({
        byMessage: withMessage(all, message, undone(all.get(message), before, emoji)),
        failed: true,
      });
    };
    this.messaging
      .react(this.conversation, message, emoji, on)
      .then((result) => {
        if (result.kind !== "done") return undo();
        if (thisChange === this.changes) {
          this.update({ byMessage: withMessage(this.current.byMessage, message, result.value) });
        }
      })
      // A port that rejects never said the reaction saved: the line under the box says so.
      .catch(undo);
  };

  private update(change: Partial<PhoneReactionsState>): void {
    this.current = { ...this.current, ...change };
    for (const listener of [...this.listeners]) listener();
  }
}

/**
 * A message's chips, in the set's own order (👍 ❤️ 😂 😮 ✅ 👀), never by count, so they don't move
 * about; an emoji nobody used has no chip. One author counts once per emoji.
 */
export function chipsOf(reactions: readonly MessageReaction[]): readonly PhoneReactionChip[] {
  return reactionEmoji.flatMap((emoji) => {
    const names = new Set<string>();
    let mine = false;
    for (const reaction of reactions) {
      if (reaction.emoji !== emoji) continue;
      if (reaction.by.kind === "me") mine = true;
      else names.add(reaction.by.name);
    }
    const all = mine ? [words.you, ...names] : [...names];
    return all.length === 0 ? [] : [{ emoji, count: all.length, mine, names: all }];
  });
}

/** Whether the person's own `emoji` is on a message. */
export function isMine(reactions: readonly MessageReaction[], emoji: ReactionEmoji): boolean {
  return reactions.some((reaction) => reaction.emoji === emoji && reaction.by.kind === "me");
}

/** A message's reactions with the person's own `emoji` added (`on`) or taken off. */
function toggled(
  reactions: readonly MessageReaction[],
  emoji: ReactionEmoji,
  on: boolean,
  at: string,
): readonly MessageReaction[] {
  const others = reactions.filter((reaction) => !mineOf(reaction, emoji));
  return on ? [...others, { emoji, by: { kind: "me" }, at }] : others;
}

/** The reactions `now` with only the person's own `emoji` as it was `before` a failed toggle. */
function undone(
  now: readonly MessageReaction[] | undefined,
  before: readonly MessageReaction[],
  emoji: ReactionEmoji,
): readonly MessageReaction[] {
  const others = (now ?? []).filter((reaction) => !mineOf(reaction, emoji));
  return [...others, ...before.filter((reaction) => mineOf(reaction, emoji))];
}

function mineOf(reaction: MessageReaction, emoji: ReactionEmoji): boolean {
  return reaction.emoji === emoji && reaction.by.kind === "me";
}

/** `all` with `message`'s reactions replaced; a message left with none drops out. */
function withMessage(
  all: PhoneReactionsByMessage,
  message: MessagingId,
  reactions: readonly MessageReaction[],
): PhoneReactionsByMessage {
  const next = new Map(all);
  if (reactions.length === 0) next.delete(message);
  else next.set(message, reactions);
  return next;
}

/** A computer of version 4 or older, or a source without reactions: the chat shows without them. */
function keepsNone(read: MessagingOutcome<unknown>): boolean {
  return (
    (read.kind === "not-sent" && read.reason === "off") ||
    (read.kind === "refused" && read.code === "not-supported")
  );
}

/** Every page of a chat's reactions, up to `maxPages`; the first that fails says why. */
async function readAll(
  messaging: PhoneMessaging,
  conversation: MessagingId,
): Promise<MessagingOutcome<PhoneReactionsByMessage>> {
  const all = new Map<MessagingId, readonly MessageReaction[]>();
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const read = await messaging.readReactions(conversation, cursor);
    if (read.kind !== "done") return read;
    for (const item of read.value.items) all.set(item.message, item.reactions);
    cursor = read.value.more;
    if (cursor === undefined) break;
  }
  return { kind: "done", value: all };
}
