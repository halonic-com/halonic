import { useEffect, useState } from "react";
import type { MessagingClient } from "../messaging-client.ts";
import { followInbox, type PhoneInboxItems } from "./phone-inbox-reads.ts";

/** The open items of the computer's Inbox while the view is `live` (see {@link followInbox}). */
export function usePhoneInbox(messaging: MessagingClient | undefined, live: boolean) {
  const [items, setItems] = useState<PhoneInboxItems>(undefined);
  useEffect(() => {
    if (messaging === undefined || !live) return;
    return followInbox(messaging, setItems);
  }, [messaging, live]);
  return items;
}
