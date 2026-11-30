import type { MessagingId } from "@halonicjs/ports";
import { useEffect, useRef } from "react";
import type { MessengerViewState } from "../messenger-view-state.ts";

/**
 * Tells the Messenger's page state which chat the page shows, so its window keeps it, and opens a chat the
 * window asked for as it reopened, now or when it's asked (`messenger.window-chat`).
 */
export function useShownChat(
  view: MessengerViewState,
  shown: MessagingId | undefined,
  open: (conversation: MessagingId) => void,
): void {
  const opening = useRef(open);
  opening.current = open;
  useEffect(() => {
    view.shown.note(shown);
  }, [view, shown]);
  useEffect(() => {
    const take = () => {
      const asked = view.shown.take();
      if (asked !== undefined) opening.current(asked);
    };
    take();
    return view.shown.onAsked(take);
  }, [view]);
}
