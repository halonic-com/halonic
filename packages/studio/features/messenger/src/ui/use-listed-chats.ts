import type { PreferenceStore } from "@halonicjs/app";
import type { ChatPins } from "../chat-pins.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";
import { useAgentPictures } from "./agent-pictures.ts";
import { useChats } from "./chats-column.tsx";
import { useWaiting } from "./needs-you.tsx";
import { type SharedState, sharedOf } from "./shared-state.ts";
import { useChatPinning } from "./use-chat-pins.tsx";
import { useReads } from "./use-shared-state.tsx";

/** No chats yet: no pictures to read. */
const noRows: readonly ConversationRow[] = [];

/** How many pages read each Messenger's chats now, so its list knows whether to read them. */
const pagesReading = new WeakMap<object, SharedState<number>>();

/**
 * Everything the Messenger's list and its content pane both show: the chats, their pictures, what
 * waits for the person and the pins. The page reads them (`page`). In the Studio window, from
 * 900px, the list is drawn apart from the page, in the window's list column
 * (`messenger.framed-list`): it shows what the page read, so nothing is read twice and the two
 * never differ. With no page drawn, the list reads them itself. What was read is kept for the
 * Messenger, not for the view that read it: when the page goes or comes back, the list keeps its
 * rows, its pictures and its Needs you count, and no picture is read again
 * (`messenger.agent-pictures`).
 */
export function useListedChats(
  messenger: Messenger,
  pins: ChatPins | undefined,
  preferences: PreferenceStore | undefined,
  page: boolean,
) {
  const reads = useReads(
    sharedOf(pagesReading, messenger, () => 0),
    page,
  );
  const chats = useChats(messenger, reads);
  const { rows, sources, readAgain } = chats;
  const pictures = useAgentPictures(messenger, rows ?? noRows);
  const waiting = useWaiting(messenger, rows, reads);
  const pinning = useChatPinning(messenger, pins, preferences, rows, sources, readAgain);
  return { ...chats, pictures, waiting, pinning };
}

/** What {@link useListedChats} gives. */
export type ListedChats = ReturnType<typeof useListedChats>;
