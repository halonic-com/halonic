import type { AiChats } from "@halonicjs/studio-feature-assistant/api";
import { useNarrow, useToastStore } from "@halonicjs/studio-kit";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { useRef } from "react";
import { homePinsIn, type PinToggle } from "../chat-pins.ts";
import { homeWords } from "../home-words.ts";
import { useHomePins } from "./use-home-pins.tsx";

/** One entry of the open chat's ··· menu. */
export interface PinEntry {
  readonly id: "pin";
  readonly label: string;
  readonly onSelect: () => void;
}

/**
 * The open chat's **Pin chat** or **Unpin chat** (`home.pinned-chats`), first in its ··· menu.
 * Each pin or unpin is read out in the page's status region. A pin past the 3 reads out "You can
 * pin up to 3 chats." on every try; the list says it under "New chat", or, while one pane shows
 * the chat and the list isn't on screen, a toast does, closing the last one so two never stack.
 */
export function usePinEntry(chats: AiChats, chatId: string, context: WorkspaceContext): PinEntry {
  const { pins } = useHomePins(chats, context);
  const onePane = useNarrow();
  const toasts = useToastStore();
  const lastToast = useRef<string | undefined>(undefined);
  const pinned = pins.includes(chatId);
  const toggle = () => {
    const toastStore = onePane ? toasts : null;
    const done = homePinsIn(chats, context).toggle(chatId, { toast: toastStore !== null });
    context.announcer.announce(spoken(done), "polite");
    if (done !== "full" || toastStore === null) return;
    if (lastToast.current !== undefined) toastStore.close(lastToast.current);
    lastToast.current = toastStore.show({ tone: "info", title: homeWords.pinsFull });
  };
  return { id: "pin", label: pinned ? homeWords.unpinChat : homeWords.pinChat, onSelect: toggle };
}

/** What the page's status region reads out after a pin or unpin. */
function spoken(done: PinToggle): string {
  if (done === "pinned") return homeWords.chatPinned;
  if (done === "unpinned") return homeWords.chatUnpinned;
  return homeWords.pinsFull;
}
