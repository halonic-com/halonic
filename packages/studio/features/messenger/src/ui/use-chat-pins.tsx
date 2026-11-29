import type { PreferenceStore } from "@halonicjs/app";
import type { MessagingId } from "@halonicjs/ports";
import { createContext, type ReactNode, use, useMemo } from "react";
import { type ChatPins, isRowOf, type PinnedChat, StoredChatPins } from "../chat-pins.ts";
import type { ConversationRow } from "../messenger.ts";
import { type SharedState, sharedOf } from "./shared-state.ts";
import { useShared } from "./use-shared-state.tsx";

/** The Messenger page's pins, shared by its list and its open chat's menu. */
export interface ChatPinning {
  /** The pinned chats, the most recently pinned first. */
  readonly pinned: readonly PinnedChat[];
  /** Whether a row's chat is pinned. */
  readonly isPinned: (row: ConversationRow) => boolean;
  /** Pins a row's chat, or unpins it when it's pinned. */
  readonly toggle: (row: ConversationRow) => void;
  /** The last pin found all the pins taken, until the next pin or unpin. */
  readonly full: boolean;
  /** Grows on each pin that finds them all taken, so the page's status reads every try. */
  readonly fullCount: number;
  /** What the last pin or unpin did, for the page's status; none after a full try. */
  readonly done: "pinned" | "unpinned" | undefined;
  /** Grows on each pin or unpin that worked, so the page's status reads a repeat again. */
  readonly doneCount: number;
}

const PinsContext = createContext<ChatPinning | undefined>(undefined);

/** The page's pins for its list and its open chat; none outside a {@link ChatPinsProvider}. */
export function useChatPins(): ChatPinning | undefined {
  return use(PinsContext);
}

/** What the page's list and its open chat's menu both know about the pins. */
interface PinsState {
  /** The pins without storage: they last as long as the page, for its list and its chat alike. */
  readonly unstored: ChatPins;
  /** The pinned chats after the last pin or unpin; before the first, as the pins list them. */
  readonly pinned: readonly PinnedChat[] | undefined;
  readonly full: { readonly shown: boolean; readonly count: number };
  readonly done: { readonly what: ChatPinning["done"]; readonly count: number };
}

/** Each Messenger's pins, for its list and its page alike. */
const pinsState = new WeakMap<object, SharedState<PinsState>>();

/**
 * One set of stored pins for each device's preferences. A write the storage refused is kept in
 * memory, and the list and the page have to see the same one.
 */
const storedPins = new WeakMap<PreferenceStore, ChatPins>();

function storedIn(preferences: PreferenceStore): ChatPins {
  const known = storedPins.get(preferences);
  if (known !== undefined) return known;
  const made = new StoredChatPins(preferences);
  storedPins.set(preferences, made);
  return made;
}

/** Before the first pin. */
function noPinYet(): PinsState {
  return {
    unstored: new StoredChatPins(null),
    pinned: undefined,
    full: { shown: false, count: 0 },
    done: { what: undefined, count: 0 },
  };
}

/**
 * The Messenger page's pins (`messenger.pinned-chats`), kept in the device's `preferences`, or for
 * this page only without them; `given` stands in for both in tests. A gone pin ({@link isGoneFrom}) or a hidden one
 * ({@link isHiddenFrom}) doesn't count toward the limit. A row whose source the read doesn't list
 * is never pinned or unpinned: `readAgain` reads the chats again instead.
 *
 * The list in the window's list column and the page share them through `owner`, the Messenger they
 * show: a pin made in the list shows in the open chat's menu, and the page's status says it.
 */
export function useChatPinning(
  owner: object,
  given: ChatPins | undefined,
  preferences: PreferenceStore | undefined,
  rows: readonly ConversationRow[] | undefined,
  sources: readonly MessagingId[] | undefined,
  readAgain: () => void,
): ChatPinning {
  const [state, setState] = useShared(sharedOf(pinsState, owner, noPinYet));
  const { unstored, full, done } = state;
  const pins = useMemo(
    () => given ?? (preferences === undefined ? unstored : storedIn(preferences)),
    [given, preferences, unstored],
  );
  const listed = useMemo(() => pins.list(), [pins]);
  const pinned = state.pinned ?? listed;
  return useMemo<ChatPinning>(() => {
    const isPinned = (row: ConversationRow) => pinned.some((pin) => isRowOf(row, pin));
    const isGone = (pin: PinnedChat) => isGoneFrom(rows ?? [], pin);
    const isHidden = (pin: PinnedChat) => isHiddenFrom(sources, pin);
    const toggle = (row: ConversationRow) => {
      const chat = { source: row.conversation.source, conversation: row.conversation.id };
      // A read that lands while the shown account changes, or a connection goes, can list a chat
      // of a source it doesn't list, which the list shows as if it were the shown account's. A
      // pin would be filed under that other source and never count, and an unpin would drop that
      // account's own pin (HAL-21537), so it's never pinned or unpinned: the chats are read again
      // for the shown account instead.
      if (isHiddenFrom(sources, chat)) return readAgain();
      const wasPinned = isPinned(row);
      const wasFull = !wasPinned && pins.pin(chat, isGone, isHidden) === "full";
      if (wasPinned) pins.unpin(chat);
      const what = wasPinned ? "unpinned" : "pinned";
      setState((last) => ({
        unstored: last.unstored,
        pinned: pins.list(),
        full: { shown: wasFull, count: last.full.count + (wasFull ? 1 : 0) },
        done: { what: wasFull ? undefined : what, count: last.done.count + (wasFull ? 0 : 1) },
      }));
    };
    return {
      pinned,
      isPinned,
      toggle,
      full: full.shown,
      fullCount: full.count,
      done: done.what,
      doneCount: done.count,
    };
  }, [pins, pinned, full, done, rows, sources, readAgain, setState]);
}

/** Gives the page's list and open chat the pins {@link useChatPinning} keeps. */
export function ChatPinsProvider({
  value,
  children,
}: {
  readonly value: ChatPinning;
  readonly children: ReactNode;
}) {
  return <PinsContext value={value}>{children}</PinsContext>;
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
