import type { MessagingId } from "@halonicjs/ports";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { PhoneMessaging } from "./phone-messenger.tsx";
import { type PhoneReactions, PhoneReactionsStore } from "./phone-reactions-store.ts";

/**
 * The open chat's reactions from a {@link PhoneReactionsStore}, read again with its messages each
 * time `reads` counts up. Undefined while the computer keeps none; the chat shows as before then.
 */
export function usePhoneReactions(
  messaging: PhoneMessaging,
  conversation: MessagingId,
  reads: number,
): PhoneReactions | undefined {
  const store = useMemo(
    () => new PhoneReactionsStore(messaging, conversation),
    [messaging, conversation],
  );
  useEffect(() => {
    // `reads` is how the chat asks for its reactions again, with its messages.
    void reads;
    store.read();
  }, [store, reads]);
  const state = useSyncExternalStore(store.subscribe, () => store.state);
  if (!state.kept) return undefined;
  return { byMessage: state.byMessage, toggle: store.toggle, failed: state.failed };
}
