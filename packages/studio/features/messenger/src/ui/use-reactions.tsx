import type {
  MessageReactions,
  MessagingId,
  ReactionEmoji,
  ReactionsByMessage,
} from "@halonicjs/ports";
import { useToastStore } from "@halonicjs/studio-kit";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { ChatReactions, type ChatReactionsState } from "../chat-reactions.ts";
import type { ConversationRow } from "../messenger.ts";
import { reactionWords } from "../reaction-words.ts";

/** A chat's reactions as its transcript shows them (`messenger.reactions`). */
export interface ReactionsView {
  /** Each message's reactions; a message without any isn't listed. */
  readonly byMessage: ReactionsByMessage;
  /** The person may add and take off their own: the source keeps reactions and is online. */
  readonly canReact: boolean;
  /** Adds the person's own `emoji` to `message`, or takes it off when it's there. */
  readonly toggle: (message: MessagingId, emoji: ReactionEmoji) => void;
}

const noStore = (): (() => void) => () => undefined;
const nothingKept = (): ChatReactionsState | undefined => undefined;

/**
 * The open chat's reactions, as {@link ChatReactions} keeps them, read again on each `changed`.
 * Undefined where nothing keeps reactions: no host serves them, or the source says
 * `not-supported`; the chat shows without them then. A toggle that couldn't be saved shows a toast.
 */
export function useReactions(
  reactions: MessageReactions | undefined,
  row: ConversationRow,
  changed: number,
  now: () => Date,
): ReactionsView | undefined {
  const conversation = row.conversation.id;
  const toasts = useToastStore();
  // Read through refs, so a new `now` or toast store on a later draw keeps the reactions read.
  const latest = useRef({ now, toasts });
  latest.current = { now, toasts };
  const store = useMemo(
    () =>
      reactions === undefined
        ? undefined
        : new ChatReactions(
            reactions,
            () => latest.current.now(),
            () => latest.current.toasts?.show({ tone: "danger", title: reactionWords.notSaved }),
          ),
    [reactions],
  );
  const state = useSyncExternalStore(store?.subscribe ?? noStore, store?.snapshot ?? nothingKept);
  // `changed` grows when the chat's messages are read again, so the reactions are read with them.
  useEffect(() => {
    store?.read(conversation);
  }, [store, conversation, changed]);
  const toggle = useCallback(
    (message: MessagingId, emoji: ReactionEmoji) => store?.toggle(message, emoji),
    [store],
  );

  if (state === undefined || !state.kept) return undefined;
  return { byMessage: state.byMessage, canReact: row.source?.state.kind === "online", toggle };
}
