import type { PreferenceStore } from "@halonicjs/app";
import type { MessagingId } from "@halonicjs/ports";
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { pinBoardOf, storedIn } from "../chat-pin-board.ts";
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
  readonly full: { readonly shown: boolean; readonly count: number };
  readonly done: { readonly what: ChatPinning["done"]; readonly count: number };
}

/** Each Messenger's pins, for its list and its page alike. */
const pinsState = new WeakMap<object, SharedState<PinsState>>();

/** Before the first pin. */
function noPinYet(): PinsState {
  return {
    unstored: new StoredChatPins(null),
    full: { shown: false, count: 0 },
    done: { what: undefined, count: 0 },
  };
}

/**
 * The Messenger page's pins, as {@link ChatPinBoard} keeps them in the device's `preferences`, or
 * for this page only without them; `given` stands in for both in tests. A row whose source the
 * read doesn't list is never pinned or unpinned: `readAgain` reads the chats again instead.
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
  const board = useMemo(
    () => pinBoardOf(given ?? (preferences === undefined ? unstored : storedIn(preferences))),
    [given, preferences, unstored],
  );
  const pinned = useSyncExternalStore(board.subscribe, board.snapshot);
  // Another window may have changed the pins since this page last showed them.
  useEffect(() => board.reload(), [board]);
  return useMemo<ChatPinning>(() => {
    const toggle = (row: ConversationRow) => {
      const result = board.toggle(row, rows, sources);
      if (result === "read-again") return readAgain();
      const wasFull = result === "full";
      setState((last) => ({
        unstored: last.unstored,
        full: { shown: wasFull, count: last.full.count + (wasFull ? 1 : 0) },
        done: { what: wasFull ? undefined : result, count: last.done.count + (wasFull ? 0 : 1) },
      }));
    };
    return {
      pinned,
      isPinned: (row: ConversationRow) => pinned.some((pin) => isRowOf(row, pin)),
      toggle,
      full: full.shown,
      fullCount: full.count,
      done: done.what,
      doneCount: done.count,
    };
  }, [board, pinned, full, done, rows, sources, readAgain, setState]);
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
