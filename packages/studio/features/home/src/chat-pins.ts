import { type PreferenceStore, preferenceStoreKey } from "@halonicjs/app";
import type { AiChats } from "@halonicjs/studio-feature-assistant/api";
import type { WorkspaceContext } from "@halonicjs/studio-shell";

/** The part of the device's preferences the pins use. */
export type ChatPinStorage = Pick<PreferenceStore, "getItem" | "setItem">;

/** How many chats of a folder the person can pin (HAL-20673 rail flows, line 22), as the Messenger. */
export const pinLimit = 3;

/**
 * How many pins this device keeps across every folder, so the key can't grow without end. Past
 * it, the oldest pin whose chat isn't listed goes first; a listed one never does.
 */
const keptLimit = 30;

/** The key the pins are kept under on this device. */
const pinsKey = "halonic.home.pins";

/** What toggling a chat's pin did; `full` keeps the pins as they were. */
export type PinToggle = "pinned" | "unpinned" | "full";

/** The pins as plain data: the same object until they change. */
export interface PinState {
  /** The pinned chats' ids, the most recently pinned first, every folder's. */
  readonly pins: readonly string[];
  /** Whether the list says "You can pin up to 3 chats.": until the next pin or unpin. */
  readonly fullInList: boolean;
}

/**
 * Home's pinned AI chats (`home.pinned-chats`) as a store, for the list column and the open
 * chat's menu alike. The pins are kept on this device, so they outlive a restart; each change reads
 * the key again first, so one window's older copy never overwrites another's newer pins. A chat
 * id names its folder's chat only, so one key holds every folder's pins: only the pins whose chats
 * the folder lists count toward its 3, and the others stay for their folder. Without storage, or
 * with storage that throws, they last as long as this page; a failed read or write is logged.
 *
 * @example
 * const pins = homePinsFor(chats, services.find(preferenceStoreKey) ?? null);
 * pins.toggle("chat-1", { toast: false }); // "pinned"
 */
export class HomeChatPins {
  readonly #storage: ChatPinStorage | null;
  readonly #listeners = new Set<() => void>();
  /** The pins as this page last read or wrote them. */
  #kept: readonly string[] = [];
  /** The folder's chats as the list last read them; unknown until the first read. */
  #listed: readonly string[] | undefined;
  #state: PinState;

  constructor(storage: ChatPinStorage | null) {
    this.#storage = storage;
    this.#state = { pins: this.#fresh(), fullInList: false };
  }

  /** The pins and the list's full line; the same object until they change. */
  readonly snapshot = (): PinState => this.#state;

  /** Calls `listener` on every change. Returns a function that stops the calls. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Takes the folder's chats as a read listed them, so only their pins count. */
  setListed(chatIds: readonly string[]): void {
    this.#listed = chatIds;
  }

  /** Whether a chat is pinned. */
  isPinned(chatId: string): boolean {
    return this.#state.pins.includes(chatId);
  }

  /**
   * Pins a chat first, or unpins it when it's pinned. With {@link pinLimit} listed pins, the pins
   * stay as they are and it says `full`; the list says so too unless `toast` says a toast does.
   */
  toggle(chatId: string, { toast }: { readonly toast: boolean }): PinToggle {
    const pins = this.#fresh();
    if (pins.includes(chatId)) {
      this.#write(pins.filter((each) => each !== chatId));
      this.#set({ pins: this.#kept, fullInList: false });
      return "unpinned";
    }
    if (pins.filter((each) => this.#isListed(each)).length >= pinLimit) {
      this.#set({ pins, fullInList: !toast });
      return "full";
    }
    const next = [chatId, ...pins];
    while (next.length > keptLimit) {
      const oldestUnlisted = next.findLastIndex((each) => !this.#isListed(each));
      if (oldestUnlisted === -1) break;
      next.splice(oldestUnlisted, 1);
    }
    this.#write(next);
    this.#set({ pins: next, fullInList: false });
    return "pinned";
  }

  /** Reads the pins again, as another window may have changed them; tells listeners on a change. */
  reload(): void {
    this.#set({ ...this.#state, pins: this.#fresh() });
  }

  /** A pin counts while the list's chats are unknown, so a pin never goes past the limit. */
  #isListed(chatId: string): boolean {
    return this.#listed?.includes(chatId) ?? true;
  }

  #set(next: PinState): void {
    const same =
      next.fullInList === this.#state.fullInList &&
      JSON.stringify(next.pins) === JSON.stringify(this.#state.pins);
    if (same) return;
    this.#state = next;
    for (const listener of [...this.#listeners]) listener();
  }

  /** The pins as another window may have just written them, now this page's copy. */
  #fresh(): readonly string[] {
    if (this.#storage === null) return this.#kept;
    try {
      const kept: unknown = JSON.parse(this.#storage.getItem(pinsKey) ?? "[]");
      this.#kept = Array.isArray(kept)
        ? kept.filter((each) => typeof each === "string").slice(0, keptLimit)
        : [];
    } catch (error) {
      console.error("Couldn't read Home's pinned chats; this page keeps its own.", error);
    }
    return this.#kept;
  }

  #write(pins: readonly string[]): void {
    this.#kept = pins;
    try {
      this.#storage?.setItem(pinsKey, JSON.stringify(pins));
    } catch (error) {
      console.error("Couldn't keep Home's pinned chats on this device.", error);
    }
  }
}

/** One store for each open folder's chats, so its list column and its pane share it. */
const stores = new WeakMap<AiChats, HomeChatPins>();

/** The pins of the folder whose chats `chats` are; made the first time they're asked for. */
export function homePinsFor(chats: AiChats, storage: ChatPinStorage | null): HomeChatPins {
  const known = stores.get(chats);
  if (known !== undefined) return known;
  const made = new HomeChatPins(storage);
  stores.set(chats, made);
  return made;
}

/** The pins of the folder whose chats `chats` are, kept in the device's preferences if it has them. */
export function homePinsIn(chats: AiChats, context: WorkspaceContext): HomeChatPins {
  return homePinsFor(chats, context.services.find(preferenceStoreKey) ?? null);
}

/** The chats split into the pinned ones, the most recently pinned first, and the others in order. */
export function pinnedFirst<Chat extends { readonly id: string }>(
  chats: readonly Chat[],
  pins: readonly string[],
): { readonly pinned: readonly Chat[]; readonly others: readonly Chat[] } {
  const pinned = pins.flatMap((pin) => chats.filter((chat) => chat.id === pin));
  const others = chats.filter((chat) => !pins.includes(chat.id));
  return { pinned, others };
}
