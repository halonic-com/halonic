import type { PreferenceStore } from "@halonicjs/app";
import type { ChatPins } from "../chat-pins.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";
import type { NeedsYouRead } from "../needs-you.ts";
import { type AgentPictures, useAgentPictures } from "./agent-pictures.ts";
import { useChats } from "./chats-column.tsx";
import { useWaiting } from "./needs-you.tsx";
import { type SharedState, sharedOf } from "./shared-state.ts";
import { useChatPinning } from "./use-chat-pins.tsx";
import { useHandedOver, useReads } from "./use-shared-state.tsx";

/** Each Messenger's pictures as its page read them, for the list in the window's column too. */
const picturesRead = new WeakMap<object, SharedState<AgentPictures | undefined>>();

/** What waits for the person as each Messenger's page read it, for the list too. */
const waitingRead = new WeakMap<object, SharedState<NeedsYouRead | undefined>>();

/** No chats: the list in the window's column reads no pictures of its own. */
const noRows: readonly ConversationRow[] = [];

/** How many pages read each Messenger's chats now, so its list knows whether to read them. */
const pagesReading = new WeakMap<object, SharedState<number>>();

/**
 * Everything the Messenger's list and its content pane both show: the chats, their pictures, what
 * waits for the person and the pins. The page reads them (`page`). In the Studio window, from
 * 900px, the list is drawn apart from the page, in the window's list column
 * (`messenger.framed-list`): it shows what the page read, so nothing is read twice and the two
 * never differ. With no page drawn, the list reads them itself.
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
  const pictures = useHandedOver(
    sharedOf(picturesRead, messenger, () => undefined),
    useAgentPictures(messenger, reads ? (rows ?? noRows) : noRows),
    reads,
  );
  const waiting = useHandedOver(
    sharedOf(waitingRead, messenger, () => undefined),
    useWaiting(messenger, reads ? rows : undefined),
    reads,
  );
  const pinning = useChatPinning(messenger, pins, preferences, rows, sources, readAgain);
  return { ...chats, pictures, waiting, pinning };
}

/** What {@link useListedChats} gives. */
export type ListedChats = ReturnType<typeof useListedChats>;
