import { type PreferenceStore, preferenceStoreKey } from "@halonicjs/app";
import type { MessagingId } from "@halonicjs/ports";
import { Button, ChevronRightIcon, useNarrow, useToastStore } from "@halonicjs/studio-kit";
import type { ChatOpens } from "@halonicjs/studio-services";
import {
  connectFrom,
  type EngineWords,
  engineWords,
  engineWordsOf,
  focusedPanelClass,
  NoConnections,
  type PlaceListPageProps,
  type PlaceViewProps,
} from "@halonicjs/studio-shell";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChatOpensService, MessengerService, MessengerViewStateService } from "../api.ts";
import { type ChatPins, type PinnedChat, pinnedFirst } from "../chat-pins.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";
import { MessengerViewState } from "../messenger-view-state.ts";
import { messengerWords } from "../messenger-words.ts";
import { WithActivity } from "./activity-host.tsx";
import { type AgentPictures, pictureOfAgent } from "./agent-pictures.ts";
import { ConversationView } from "./conversation-view.tsx";
import { useFadeIn } from "./load-states.tsx";
import { ChatsList, type ChatsListPlace, chatsListOf } from "./messenger-list.tsx";
import { NeedsYouPanel } from "./needs-you.tsx";
import { useChatOpens } from "./use-chat-opens.tsx";
import { type ChatPinning, ChatPinsProvider } from "./use-chat-pins.tsx";
import { useLeft } from "./use-left.tsx";
import { useListedChats } from "./use-listed-chats.ts";
import { type OpenChatSlot, useOpenChat } from "./use-open-chat.tsx";
import { useShownChat } from "./use-shown-chat.tsx";

/** The props of {@link MessengerPage}. */
export interface MessengerPageProps {
  readonly messenger: Messenger;
  /** What the page shows and was asked to show (`MessengerViewStateService`); without it, its own. */
  readonly view?: MessengerViewState | undefined;
  /** The pinned chats; kept on this device by default (`messenger.pinned-chats`). */
  readonly pins?: ChatPins | undefined;
  /** Where the pins and the activity panel's choice are kept; without it, for this page only. */
  readonly preferences?: PreferenceStore | undefined;
  /** Opens Settings › Connections; without it, the page with nothing connected has no button. */
  readonly onConnect?: () => void;
  /** How a failed read says the engine isn't answering, worded for where the Studio runs. */
  readonly words?: EngineWords;
  /** The chats quick ask's box hands over, each opened with the focus in its box. */
  readonly opens?: ChatOpens | undefined;
  /** Where the Studio window keeps the tab's open chat; without it, the page keeps it itself. */
  readonly slot?: OpenChatSlot | undefined;
  /**
   * The Studio window draws the list in its list column (`MessengerList`), so the page is the
   * content pane alone.
   */
  readonly listInFrame?: boolean | undefined;
}

/**
 * The Messenger in the new design (HAL-20730): the list column on the left and the open
 * conversation in the content pane beside it, past a 1px line, both on the panel colour
 * (`messenger.framed-list`, `kit.list-column`). It reads the list when it opens and whenever a
 * source says it changed.
 *
 * A window narrower than 900px (`useNarrow`, such as 320px or 400 % zoom) shows one pane at a
 * time, as the Inbox does: the list, or the open chat with **Back to chats**, which puts focus
 * back on the chat's row. Opening a chat there puts focus in
 * its box (HAL-18074 MS5).
 *
 * With nothing connected, the panel says so and offers Connect Paperclip, instead
 * of an empty list that looks like a Paperclip with no chats.
 *
 * Leaving a channel says so in the page's status region and puts focus on the row that took its
 * place in the list (`useLeft`, HAL-18835).
 *
 * A chat quick ask's box hands over opens with the focus in its box (`useChatOpens`, HAL-19097).
 *
 * In the Studio window, from 900px, the window draws the list in its one list column
 * (`listInFrame`, `MessengerList`) and the page is the content pane alone. The two share the chats
 * as the page read them, the pins and the tab's open chat (`slot`).
 */
export function MessengerPage({
  messenger,
  view: givenView,
  onConnect,
  words = engineWords["desktop-app"],
  opens,
  pins,
  preferences,
  slot,
  listInFrame = false,
}: MessengerPageProps) {
  // A test that draws the page alone gives no view state: the page keeps its own.
  const [ownView] = useState(() => new MessengerViewState(messenger));
  const view = givenView ?? ownView;
  const listed = useListedChats(messenger, pins, preferences, true);
  const { rows, connected, changed, readAgain, pictures, waiting, pinning } = listed;
  // One chat or the "Needs you" panel shows in the content pane (`messenger.needs-you`).
  const { selected, needsYou, setSelected, openNeedsYou } = useOpenChat(slot);

  const open = rows?.find((row) => row.conversation.id === selected);
  const onePaneState = useOnePane(selected, setSelected);
  const { onePane, list, chat } = onePaneState;
  // A chat handed over or picked here wins over the chat the window kept (`messenger.window-chat`).
  const select = (conversation: MessagingId) => {
    view.shown.choose();
    onePaneState.select(conversation);
  };
  useFadeIn(chat, needsYou ? "needs-you" : open?.conversation.id);
  const openHandedOver = (conversation: MessagingId) => {
    view.shown.choose();
    setSelected(conversation);
  };
  useChatOpens(opens, openHandedOver, open?.conversation.id, chat);
  useShownChat(view, open?.conversation.id, setSelected);
  // In one pane, nothing connected shows the panel, so a narrow window still offers Connect.
  const somethingOpen = open !== undefined || needsYou;
  const panelFirst = somethingOpen || connected === false;
  const listHidden = onePane && panelFirst;
  // The Studio window has the frame and the `main` landmark already; the page fills its panel.
  const inStudio = slot !== undefined;
  const listPlace = ownListPlace(onePane, listHidden, listInFrame);
  const toasted = usePinsFullToast(pinning.fullCount, listHidden);
  // Leaving finds the row that takes the channel's place in the order the list shows it.
  const { said, leave } = useLeft(list, shownOrder(rows, pinning.pinned));
  const left = () => {
    if (open !== undefined) leave(open);
    setSelected(undefined);
    readAgain();
  };
  // An open chat reads its messages, so marking it unread closes it, as Mail does, and focus goes
  // back to its row, now with its count (`messenger.read-marks`).
  const markUnread = () => {
    if (open !== undefined) messenger.markUnread(open);
    onePaneState.back();
  };
  return (
    <ChatPinsProvider value={pinning}>
      <div className={inStudio ? studioPageClass : pageClass}>
        {/* The page's heading and status come first, so they read before the list, and stay while
          one pane shows the chat; both are out of the flow, so they take no room. */}
        <h1 className="sr-only">{messengerWords.title}</h1>
        <PageStatus said={said} pinning={pinning} silent={listHidden} toasted={toasted} />
        {listPlace === undefined ? null : (
          <ChatsList
            messenger={messenger}
            listed={listed}
            place={listPlace}
            words={words}
            selected={selected}
            needsYou={needsYou}
            onSelect={select}
            onNeedsYou={() => {
              view.shown.choose();
              openNeedsYou();
            }}
            listRef={list}
          />
        )}

        {onePane && !panelFirst ? null : (
          <WithActivity messenger={messenger} row={open} words={words} preferences={preferences}>
            <ContentPane
              paneRef={chat}
              landmark={!inStudio}
              onBack={onePane && somethingOpen ? onePaneState.back : undefined}
            >
              {needsYou ? (
                <NeedsYouPanel
                  messenger={messenger}
                  read={waiting}
                  pictureOf={(agent) => pictureOfAgent(pictures, rows ?? [], agent)}
                  onOpenChat={select}
                  onAnswered={readAgain}
                />
              ) : (
                <Panel
                  messenger={messenger}
                  loaded={rows !== undefined}
                  words={words}
                  connected={connected}
                  open={open}
                  changed={changed}
                  pictures={pictures}
                  onConnect={onConnect}
                  onLeft={left}
                  onChanged={readAgain}
                  onMarkUnread={markUnread}
                />
              )}
            </ContentPane>
          </WithActivity>
        )}
      </div>
    </ChatPinsProvider>
  );
}

/**
 * Where the page draws its own list of chats: beside the chat, or as its one pane under 900px.
 * None while one pane shows the chat (`hidden`), or while the Studio window draws the list in its
 * list column (`inFrame`).
 */
function ownListPlace(
  onePane: boolean,
  hidden: boolean,
  inFrame: boolean,
): ChatsListPlace | undefined {
  if (hidden || inFrame) return undefined;
  return onePane ? "one-pane" : "beside";
}

/**
 * The page's status region: what Leave said, "Chat pinned." or "Chat unpinned." after the ··· menu
 * (focus goes back to ···, so nothing else says it), and "You can pin up to 3 chats." on every pin that
 * finds them all taken, except a pin whose toast said it (one pane), even once the list is back.
 */
function PageStatus({
  said,
  pinning,
  silent,
  toasted,
}: {
  readonly said: { readonly text: string; readonly count: number };
  readonly pinning: ChatPinning;
  /** One pane shows the chat, so a toast says it. */
  readonly silent: boolean;
  /** The last full pin a toast said. */
  readonly toasted: number;
}) {
  const sayPinsFull = pinning.full && !silent && pinning.fullCount !== toasted;
  return (
    // Not atomic: the region keeps earlier lines, so only the newly keyed line is read.
    <p role="status" aria-atomic="false" className="sr-only" data-page-status>
      <span key={said.count}>{said.text}</span>
      <span key={`pin-${pinning.doneCount}`}>{pinWords(pinning.done)}</span>
      <span key={`pins-${pinning.fullCount}`}>{sayPinsFull ? messengerWords.pinsFull : ""}</span>
    </p>
  );
}

/** What the page's status says after a pin or unpin worked. */
function pinWords(done: ChatPinning["done"]): string {
  if (done === "pinned") return messengerWords.chatPinned;
  if (done === "unpinned") return messengerWords.chatUnpinned;
  return "";
}

/**
 * While one pane shows the chat, the list's "You can pin up to 3 chats." isn't on screen, so a
 * pin that finds them all taken says it in a toast instead (Noah's look check on HAL-21047),
 * closing the last one first so two never stack. Gives the full pin the last toast said.
 */
function usePinsFullToast(fullCount: number, listHidden: boolean): number {
  const toasts = useToastStore();
  const seen = useRef(fullCount);
  const open = useRef<string | undefined>(undefined);
  const [toasted, setToasted] = useState(0);
  useEffect(() => {
    if (fullCount === seen.current) return;
    seen.current = fullCount;
    if (!listHidden || toasts === undefined || toasts === null) return;
    if (open.current !== undefined) toasts.close(open.current);
    open.current = toasts.show({ tone: "info", title: messengerWords.pinsFull });
    setToasted(fullCount);
  }, [fullCount, listHidden, toasts]);
  return toasted;
}

/** The rows in the order the list shows them: the pinned ones first (`messenger.pinned-chats`). */
function shownOrder(
  rows: readonly ConversationRow[] | undefined,
  pinned: readonly PinnedChat[],
): readonly ConversationRow[] | undefined {
  if (rows === undefined) return undefined;
  const split = pinnedFirst(rows, pinned);
  return [...split.pinned, ...split.others];
}

/**
 * The page: the window's one framed panel, rounded corners and a 1px line on the frame, that holds
 * the list column and the chat (`messenger.framed-list`, `shell.focused-apps`).
 */
const pageClass = `flex h-full min-h-0 min-w-0 flex-1 ${focusedPanelClass}`;

/**
 * The page in the Studio window: it fills the window's own framed panel, with no frame of its own
 * (`messenger.framed-list`).
 */
const studioPageClass = "flex h-full min-h-0 min-w-0 flex-1";

/** The content pane that holds the open chat: the rest of the width, on the panel colour. */
const contentPaneClass = "flex min-h-0 min-w-0 flex-1 flex-col bg-app-panel";

/**
 * **Back to chats**'s row. The chevron's first painted pixel sits on the chat header's picture,
 * 16px in (Noah's look check of 0.2.1, HAL-22593): the row's 4px, the button's 1px border, its 6px
 * start padding and the chevron's 5px inset. The start padding holds with every pointer (the kit
 * gives a touch screen 16px), so the button's box stays inside the panel and its focus ring and
 * fill keep their left side (Noah's design check, HAL-22614).
 */
const backRowClass = "ps-1 pe-2 pt-2 *:ps-1.5!";

/** The back chevron: the kit's chevron turned to point back, the way the words read. */
function BackChevron() {
  return (
    <span data-back-chevron className="inline-grid size-full rotate-180 rtl:rotate-0 *:size-full">
      <ChevronRightIcon />
    </span>
  );
}

/**
 * The content pane: the open chat, "Needs you" or the panel's one message, under **Back to chats**
 * while one pane shows at a time. It is the window's `main` landmark in the Messenger's own window;
 * the Studio window's page is that landmark already, so there it is a plain `div`.
 */
function ContentPane({
  paneRef,
  landmark,
  onBack,
  children,
}: {
  readonly paneRef: RefObject<HTMLElement | null>;
  readonly landmark: boolean;
  /** Goes back to the list; without it, there is no Back button. */
  readonly onBack: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  const Pane = landmark ? "main" : "div";
  return (
    <Pane
      ref={(element: HTMLElement | null) => {
        paneRef.current = element;
      }}
      data-part="content-pane"
      className={contentPaneClass}
    >
      {onBack === undefined ? null : (
        <div className={backRowClass}>
          <Button variant="ghost" size="sm" icon={<BackChevron />} onClick={onBack}>
            {messengerWords.backToChats}
          </Button>
        </div>
      )}
      {children}
    </Pane>
  );
}

/** The panel: nothing connected, no chat picked yet, or the open chat. */
function Panel({
  messenger,
  loaded,
  words,
  connected,
  open,
  changed,
  pictures,
  onConnect,
  onLeft,
  onChanged,
  onMarkUnread,
}: {
  readonly messenger: Messenger;
  readonly loaded: boolean;
  readonly words: EngineWords;
  readonly connected: boolean | undefined;
  readonly open: ConversationRow | undefined;
  readonly changed: number;
  readonly pictures: AgentPictures;
  readonly onConnect: (() => void) | undefined;
  readonly onLeft: () => void;
  readonly onChanged: () => void;
  readonly onMarkUnread: () => void;
}) {
  if (connected === false) {
    return <NoConnections line={messengerWords.noConnections.line} onConnect={onConnect} />;
  }
  // While the chats load, or failed to, the list's column says so; the panel stays empty.
  if (!loaded) return null;
  if (open === undefined) {
    return <p className="m-auto text-small text-fg-muted">{messengerWords.pickChat}</p>;
  }
  return (
    <ConversationView
      key={open.conversation.id}
      messenger={messenger}
      row={open}
      changed={changed}
      pictures={pictures}
      words={words}
      onLeft={onLeft}
      onChanged={onChanged}
      onMarkUnread={onMarkUnread}
    />
  );
}

/**
 * Below 900px one pane shows at a time, and the other is gone until it shows again; so focus moves
 * once it has rendered: into the box of the chat a row opened, and back to the row from the chat.
 */
function useOnePane(
  selected: MessagingId | undefined,
  setSelected: (conversation: MessagingId | undefined) => void,
) {
  const onePane = useNarrow();
  const list = useRef<HTMLElement>(null);
  const chat = useRef<HTMLElement>(null);
  const select = (conversation: MessagingId) => {
    if (!onePane) return setSelected(conversation);
    flushSync(() => setSelected(conversation));
    chat.current?.querySelector<HTMLElement>("textarea")?.focus();
  };
  const back = () => {
    flushSync(() => setSelected(undefined));
    // The kit's plain row carries the chat's id; its first button is the row itself.
    const chats = chatsListOf(list)?.querySelectorAll<HTMLElement>("[data-row-id]") ?? [];
    const row = [...chats].find((each) => each.getAttribute("data-row-id") === selected);
    row?.querySelector<HTMLElement>("button")?.focus();
  };
  return { onePane, list, chat, select, back };
}

/**
 * The Messenger's focused app, Halonic Messenger (`shell.focused-apps`): the open workspace's
 * Messenger, with its list column and the open chat on the window's one framed panel.
 */
export function MessengerWindow({ context }: PlaceViewProps) {
  const onConnect = connectFrom(context);
  return (
    <MessengerPage
      messenger={context.services.get(MessengerService)}
      view={context.services.get(MessengerViewStateService)}
      words={engineWordsOf(context)}
      opens={context.services.find(ChatOpensService)}
      preferences={context.services.find(preferenceStoreKey)}
      {...(onConnect === undefined ? {} : { onConnect })}
    />
  );
}

/**
 * Messenger's page in the Studio window (`shell.rail-entry-page`, `messenger.rail-entry`), on the
 * desktop and on a phone. From a window 900px wide the window draws the chats in its one list
 * column (`MessengerListColumn`) and this page is the chat alone; under 900px and on a phone it
 * draws its own list, one pane at a time.
 *
 * It takes no `ChatOpensService`: a chat quick ask hands over belongs to Halonic Messenger's own
 * window (`messenger.open-from-quick-ask`), and the shell refuses a take from any other.
 */
export function MessengerTabPage({ context, open, setOpen, listInFrame }: PlaceListPageProps) {
  const onConnect = connectFrom(context);
  return (
    <MessengerPage
      messenger={context.services.get(MessengerService)}
      view={context.services.get(MessengerViewStateService)}
      words={engineWordsOf(context)}
      preferences={context.services.find(preferenceStoreKey)}
      slot={{ open, setOpen }}
      listInFrame={listInFrame}
      {...(onConnect === undefined ? {} : { onConnect })}
    />
  );
}
