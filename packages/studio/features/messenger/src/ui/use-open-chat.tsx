import type { MessagingId } from "@halonicjs/ports";
import { useState } from "react";

/**
 * Where the Studio window keeps what a tab's Messenger has open, shared by the list in the
 * window's list column and the page: the shell's `PlaceSlotProps`, without the context.
 */
export interface OpenChatSlot {
  readonly open: string | undefined;
  readonly setOpen: (id: string | undefined) => void;
}

/** What the Messenger's content pane shows: one chat, the "Needs you" panel, or neither. */
export interface OpenChat {
  /** The open chat, or `undefined` for none. */
  readonly selected: MessagingId | undefined;
  /** The "Needs you" panel shows in the chat's place (`messenger.needs-you`). */
  readonly needsYou: boolean;
  /** Opens a chat in place of what shows, or closes what shows with `undefined`. */
  readonly setSelected: (conversation: MessagingId | undefined) => void;
  /** Opens the "Needs you" panel in place of the open chat. */
  readonly openNeedsYou: () => void;
}

/** What the slot holds while the "Needs you" panel shows. */
const needsYouKey = "needs-you";

/**
 * A chat's id in the slot, set apart from {@link needsYouKey} whatever a source names its chats.
 */
const chatPrefix = "chat:";

/**
 * What the Messenger has open (`messenger.framed-list`): kept in the window's `slot` for the tab,
 * so the list in the window's list column and the page agree and a tab comes back to its chat, or
 * in the page itself without one, as in the Messenger's own window.
 */
export function useOpenChat(slot: OpenChatSlot | undefined): OpenChat {
  const [own, setOwn] = useState<string | undefined>(undefined);
  const open = slot === undefined ? own : slot.open;
  const setOpen = slot === undefined ? setOwn : slot.setOpen;
  return {
    selected: open?.startsWith(chatPrefix) === true ? open.slice(chatPrefix.length) : undefined,
    needsYou: open === needsYouKey,
    setSelected: (conversation) =>
      setOpen(conversation === undefined ? undefined : `${chatPrefix}${conversation}`),
    openNeedsYou: () => setOpen(needsYouKey),
  };
}
