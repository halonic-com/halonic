import { type PreferenceStore, preferenceStoreKey } from "@halonicjs/app";
import type { MessagingId } from "@halonicjs/ports";
import { listColumnClass } from "@halonicjs/studio-kit/list-column";
import {
  type EngineWords,
  engineWords,
  engineWordsOf,
  type PlaceSlotProps,
} from "@halonicjs/studio-shell";
import type { RefObject } from "react";
import { MessengerService, MessengerViewStateService } from "../api.ts";
import type { ChatPins } from "../chat-pins.ts";
import type { Messenger } from "../messenger.ts";
import type { MessengerViewState } from "../messenger-view-state.ts";
import { messengerWords } from "../messenger-words.ts";
import { ChatsColumn } from "./chats-column.tsx";
import { NewMenu } from "./new-menu.tsx";
import { ChatPinsProvider } from "./use-chat-pins.tsx";
import { type ListedChats, useListedChats } from "./use-listed-chats.ts";
import { type OpenChatSlot, useOpenChat } from "./use-open-chat.tsx";

/**
 * Where the list of chats is drawn: beside the chat in the page, as the page's one pane under
 * 900px, or in the Studio window's list column, apart from the page.
 */
export type ChatsListPlace = "beside" | "one-pane" | "window-column";

/**
 * The list column beside the chat in the new design (`messenger.framed-list`): the kit's one
 * list-column size (`kit.list-column`), past a 1px line from the chat.
 */
const besideClass = `${listColumnClass} flex shrink-0 flex-col border-e border-border`;

/** The list on its own: the page's one pane, or the window's list column at the width it sets. */
const aloneClass = "flex min-h-0 min-w-0 flex-1 flex-col";

/** The list of chats in the window: the page's own, or the one in the window's list column. */
const chatsListSelector = "nav[data-messenger-chats]";

/**
 * The list of chats to move the focus in: the page's own (`list`), or, while the Studio window
 * draws it in its list column, the one found there. The two are never drawn at once.
 */
export function chatsListOf(list: RefObject<HTMLElement | null>): HTMLElement | null {
  return list.current ?? document.querySelector<HTMLElement>(chatsListSelector);
}

/** The props of {@link ChatsList}. */
export interface ChatsListProps {
  readonly messenger: Messenger;
  readonly listed: ListedChats;
  readonly place: ChatsListPlace;
  readonly words: EngineWords;
  readonly selected: MessagingId | undefined;
  /** The "Needs you" panel is open. */
  readonly needsYou: boolean;
  readonly onSelect: (conversation: MessagingId) => void;
  readonly onNeedsYou: () => void;
  readonly listRef?: RefObject<HTMLElement | null>;
}

/**
 * The Messenger's list of chats, the Messenger landmark: "Chats" with search and **New ▾**, the
 * "Needs you" entry and the rows. With nothing connected the panel's No connections is the one
 * message, never an empty landmark (HAL-18316 MS12): the list is left out, so the message centres
 * in the one panel (`messenger.framed-list`).
 */
export function ChatsList({
  messenger,
  listed,
  place,
  words,
  selected,
  needsYou,
  onSelect,
  onNeedsYou,
  listRef,
}: ChatsListProps) {
  if (listed.connected === false) return null;
  // A channel made or joined is read into the list, then opened.
  const openChannel = (channel: MessagingId) => {
    listed.readAgain();
    onSelect(channel);
  };
  return (
    <nav
      ref={listRef}
      aria-label={messengerWords.title}
      data-messenger-chats=""
      data-part={place === "window-column" ? undefined : "list-column"}
      className={place === "beside" ? besideClass : aloneClass}
    >
      <ChatsColumn
        messenger={messenger}
        rows={listed.rows}
        connected={listed.connected}
        failure={listed.failure}
        words={words}
        onRetry={listed.readAgain}
        selected={selected}
        onSelect={onSelect}
        pictures={listed.pictures}
        waiting={listed.waiting?.waiting}
        needsYou={needsYou}
        onNeedsYou={onNeedsYou}
        newMenu={<NewMenu messenger={messenger} onOpen={openChannel} />}
        team={place === "window-column"}
      />
    </nav>
  );
}

/** The props of {@link MessengerList}. */
export interface MessengerListProps {
  readonly messenger: Messenger;
  /** The page's state (`MessengerViewStateService`), told when a chat is picked here. */
  readonly view?: MessengerViewState | undefined;
  /** Where the window keeps the tab's open chat, which the page beside the list shows. */
  readonly slot: OpenChatSlot;
  /** The pinned chats, as the page's; kept on this device by default. */
  readonly pins?: ChatPins | undefined;
  readonly preferences?: PreferenceStore | undefined;
  readonly words?: EngineWords;
}

/**
 * The Messenger's list of chats on its own, for the Studio window's list column
 * (`messenger.framed-list`). Beside the Messenger's page it shows the chats that page read, with
 * the page's pins; while no tab shows that page, as on a place the Messenger's entry holds, it
 * reads them itself. A row or "Needs you" picked here opens in the page, which says what a pin did.
 */
export function MessengerList({
  messenger,
  view,
  slot,
  pins,
  preferences,
  words = engineWords["desktop-app"],
}: MessengerListProps) {
  const listed = useListedChats(messenger, pins, preferences, false);
  const shown = useOpenChat(slot);
  // A chat picked here wins over the chat the window kept (`messenger.window-chat`).
  const select = (conversation: MessagingId) => {
    view?.shown.choose();
    shown.setSelected(conversation);
  };
  const openNeedsYou = () => {
    view?.shown.choose();
    shown.openNeedsYou();
  };
  return (
    <ChatPinsProvider value={listed.pinning}>
      <ChatsList
        messenger={messenger}
        listed={listed}
        place="window-column"
        words={words}
        selected={shown.selected}
        needsYou={shown.needsYou}
        onSelect={select}
        onNeedsYou={openNeedsYou}
      />
    </ChatPinsProvider>
  );
}

/**
 * Messenger's list in the Studio window's list column, from a window 900px wide
 * (`shell.rail-entry-page`): the open workspace's chats, in place of the places.
 */
export function MessengerListColumn({ context, open, setOpen }: PlaceSlotProps) {
  return (
    <MessengerList
      messenger={context.services.get(MessengerService)}
      view={context.services.get(MessengerViewStateService)}
      slot={{ open, setOpen }}
      preferences={context.services.find(preferenceStoreKey)}
      words={engineWordsOf(context)}
    />
  );
}
