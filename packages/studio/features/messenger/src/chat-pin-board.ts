import type { PreferenceStore } from "@halonicjs/app";
import type { MessagingId } from "@halonicjs/ports";
import { type ChatPins, isRowOf, type PinnedChat, StoredChatPins } from "./chat-pins.ts";
import type { ConversationRow } from "./messenger.ts";

/** What toggling a row's pin did; `read-again` when its source isn't listed and nothing changed. */
export type PinToggle = "pinned" | "unpinned" | "full" | "read-again";

/**
 * The pinned chats as a store (`messenger.pinned-chats`), for the page's list and its open chat's
 * menu alike, and for any other renderer: `snapshot` is the pins as plain data, the most recently
 * pinned first, and `subscribe` hears each change. A gone pin ({@link isGoneFrom}) or a hidden one
 * ({@link isHiddenFrom}) doesn't count toward the limit.
 *
 * @example
 * const board = pinBoardOf(new StoredChatPins(preferences));
 * board.toggle(row, rows, sourceIds); // "pinned"
 */
export class ChatPinBoard {
  private pinned: readonly PinnedChat[];
  private readonly listeners = new Set<() => void>();
  private readonly pins: ChatPins;

  constructor(pins: ChatPins) {
    this.pins = pins;
    this.pinned = pins.list();
  }

  /** The pinned chats; the same array until they change. */
  readonly snapshot = (): readonly PinnedChat[] => this.pinned;

  /** Calls `listener` on every change. Returns a function that stops the calls. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Whether a row's chat is pinned. */
  isPinned(row: ConversationRow): boolean {
    return this.pinned.some((pin) => isRowOf(row, pin));
  }

  /**
   * Pins a row's chat, or unpins it when it's pinned. `rows` and `sources` are what the page last
   * read; a row whose source they don't list is never pinned or unpinned (`read-again`).
   */
  toggle(
    row: ConversationRow,
    rows: readonly ConversationRow[] | undefined,
    sources: readonly MessagingId[] | undefined,
  ): PinToggle {
    const chat = { source: row.conversation.source, conversation: row.conversation.id };
    // A read that lands while the shown account changes, or a connection goes, can list a chat
    // of a source it doesn't list, which the list shows as if it were the shown account's. A
    // pin would be filed under that other source and never count, and an unpin would drop that
    // account's own pin (HAL-21537), so it's never pinned or unpinned: the chats are read again
    // for the shown account instead.
    if (isHiddenFrom(sources, chat)) return "read-again";
    if (this.isPinned(row)) {
      this.pins.unpin(chat);
      this.reload();
      return "unpinned";
    }
    const isGone = (pin: PinnedChat) => isGoneFrom(rows ?? [], pin);
    const isHidden = (pin: PinnedChat) => isHiddenFrom(sources, pin);
    const result = this.pins.pin(chat, isGone, isHidden);
    this.reload();
    return result;
  }

  /** Reads the pins again, as another window may have changed them; tells listeners on a change. */
  reload(): void {
    const pinned = this.pins.list();
    if (JSON.stringify(pinned) === JSON.stringify(this.pinned)) return;
    this.pinned = pinned;
    for (const listener of [...this.listeners]) listener();
  }
}

/** One board for each set of pins, so the list, the page and the service share it. */
const boards = new WeakMap<ChatPins, ChatPinBoard>();

/** The board over `pins`; made the first time it's asked for. */
export function pinBoardOf(pins: ChatPins): ChatPinBoard {
  const known = boards.get(pins);
  if (known !== undefined) return known;
  const made = new ChatPinBoard(pins);
  boards.set(pins, made);
  return made;
}

/**
 * One set of stored pins for each device's preferences. A write the storage refused is kept in
 * memory, and the list and the page have to see the same one.
 */
const storedPins = new WeakMap<PreferenceStore, ChatPins>();

/** The pins kept in the device's `preferences`. */
export function storedIn(preferences: PreferenceStore): ChatPins {
  const known = storedPins.get(preferences);
  if (known !== undefined) return known;
  const made = new StoredChatPins(preferences);
  storedPins.set(preferences, made);
  return made;
}

/**
 * Whether a pinned chat is gone, as `messenger.read-marks` decides for its marks: its source is
 * online and lists chats, but not this one. An offline source, or one whose read listed nothing
 * (a failed read, say), keeps its pins.
 */
export function isGoneFrom(rows: readonly ConversationRow[], pin: PinnedChat): boolean {
  const fromSource = rows.filter((row) => row.conversation.source === pin.source);
  const online = fromSource.some((row) => row.source?.state.kind === "online");
  return online && !fromSource.some((row) => isRowOf(row, pin));
}

/**
 * Whether a pinned chat's source isn't listed (once the sources are read): another account's, or a
 * connection removed from Connections. Its pin is kept but doesn't count toward the limit.
 */
export function isHiddenFrom(
  sources: readonly MessagingId[] | undefined,
  pin: PinnedChat,
): boolean {
  return sources !== undefined && !sources.includes(pin.source);
}
