import type { Conversation, MessagingId } from "@halonicjs/ports";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  type ChatDraft,
  ChatDraftsStore,
  type DraftMessaging,
  type DraftSending,
  draftTexts,
  noDraft,
} from "./chat-drafts.ts";

/** Every chat's draft while the tab is open, and the sends that change them. */
export interface ChatDrafts {
  readonly draftOf: (id: MessagingId) => ChatDraft;
  /** The row's "Draft: …" texts: none for a chat whose message is on its way. */
  readonly texts: ReadonlyMap<MessagingId, string>;
  /** Keeps what was left in a chat's box when it closed. */
  readonly keep: (id: MessagingId, text: string) => void;
  /** Sends `text` once; true when the computer took it. */
  readonly send: (
    conversation: Conversation,
    text: string,
    to: readonly MessagingId[],
  ) => Promise<boolean>;
}

/** A {@link ChatDraftsStore} for as long as the Messenger tab shows, sending through its props. */
export function useChatDrafts(messaging: DraftMessaging, computer: string): ChatDrafts {
  // A send reads the props it was made with, as the tab's own callbacks do.
  const sending = useRef<DraftSending>({ messaging, computer });
  sending.current = { messaging, computer };
  const [store] = useState(() => new ChatDraftsStore(() => sending.current));
  const drafts = useSyncExternalStore(store.subscribe, () => store.drafts);
  const texts = useMemo(() => draftTexts(drafts), [drafts]);
  return {
    draftOf: (id) => drafts.get(id) ?? noDraft,
    texts,
    keep: store.keep,
    send: store.send,
  };
}
