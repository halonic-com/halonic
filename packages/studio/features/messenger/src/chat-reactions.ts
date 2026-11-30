import type {
  MessageReaction,
  MessageReactions,
  MessagingId,
  ReactionEmoji,
  ReactionsByMessage,
} from "@halonicjs/ports";
import { isMine, toggled, undone } from "./reactions.ts";

/** What {@link ChatReactions} holds: plain data, for a screen or another renderer to draw. */
export interface ChatReactionsState {
  /** Each message's reactions; a message without any isn't listed. */
  readonly byMessage: ReactionsByMessage;
  /** False once the source says it keeps no reactions (`not-supported`). */
  readonly kept: boolean;
}

/**
 * The open chat's reactions (`messenger.reactions`), read again with its messages on each change,
 * for every message the chat holds, old ones included. A read that fails keeps the reactions it
 * had and never fails the chat. A toggle shows at once; if saving it fails, it goes back and
 * `notSaved` runs, so the screen can say so.
 *
 * @example
 * const chat = new ChatReactions(reactions, () => new Date(), () => toasts.show(…));
 * chat.subscribe(() => draw(chat.snapshot()));
 * chat.read(conversation);
 * chat.toggle(message, "👍");
 */
export class ChatReactions {
  private state: ChatReactionsState = { byMessage: {}, kept: true };
  private readonly listeners = new Set<() => void>();
  // Counts the reads and toggles, so an answer older than the newest change never shows.
  private changes = 0;
  private readonly reactions: MessageReactions;
  private readonly now: () => Date;
  private readonly notSaved: () => void;

  constructor(reactions: MessageReactions, now: () => Date, notSaved: () => void) {
    this.reactions = reactions;
    this.now = now;
    this.notSaved = notSaved;
  }

  /** The reactions now; the same object until they change. */
  readonly snapshot = (): ChatReactionsState => this.state;

  /** Calls `listener` on every change. Returns a function that stops the calls. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Reads `conversation`'s reactions again; an answer a newer read or toggle overtook is dropped. */
  read(conversation: MessagingId): void {
    this.changes += 1;
    const thisRead = this.changes;
    this.reactions
      .list(conversation)
      .then((read) => {
        if (thisRead !== this.changes) return;
        if (read.outcome === "read") this.set({ ...this.state, byMessage: read.reactions });
        else if (read.reason === "not-supported") this.set({ ...this.state, kept: false });
      })
      .catch(reportRead);
  }

  /** Adds the person's own `emoji` to `message`, or takes it off when it's there. */
  toggle(message: MessagingId, emoji: ReactionEmoji): void {
    this.changes += 1;
    const thisChange = this.changes;
    const before = this.state.byMessage[message] ?? [];
    const on = !isMine(before, emoji);
    this.setMessage(message, toggled(before, emoji, on, this.now().toISOString()));
    // Only this emoji goes back: a later toggle of another may have saved meanwhile.
    const undo = () => {
      this.setMessage(message, undone(this.state.byMessage[message] ?? [], before, emoji));
      this.notSaved();
    };
    this.reactions
      .react(message, emoji, on)
      .then((result) => {
        if (result.outcome === "refused") return undo();
        if (thisChange === this.changes) this.setMessage(message, result.reactions);
      })
      .catch((error: unknown) => {
        console.error("The reaction couldn't be saved:", error);
        undo();
      });
  }

  /** `message`'s reactions replaced; a message left with none drops out. */
  private setMessage(message: MessagingId, reactions: readonly MessageReaction[]): void {
    const { [message]: _gone, ...rest } = this.state.byMessage;
    const byMessage = reactions.length === 0 ? rest : { ...rest, [message]: reactions };
    this.set({ ...this.state, byMessage });
  }

  private set(state: ChatReactionsState): void {
    this.state = state;
    for (const listener of [...this.listeners]) listener();
  }
}

/** A read that failed: the chat shows the reactions it had, and the console keeps the error. */
function reportRead(error: unknown): void {
  console.error("The chat's reactions couldn't be read:", error);
}
