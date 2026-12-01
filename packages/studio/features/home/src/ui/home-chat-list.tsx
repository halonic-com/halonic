import { List } from "@halonicjs/studio-kit";
import { pinnedFirst } from "../chat-pins.ts";
import { homeWords } from "../home-words.ts";
import type { ListedChat } from "../open-chat.ts";

/** Props for {@link ChatList}. */
export interface ChatListProps {
  readonly chats: readonly ListedChat[] | undefined;
  /** The pinned chats' ids, the most recently pinned first; any folder's. */
  readonly pins: readonly string[];
  readonly open: string | undefined;
  readonly onOpen: (chatId: string) => void;
  readonly onOpenInNewTab: (chatId: string) => void;
}

/**
 * The AI chats under "New chat" (`home.list-column`): the pinned ones first under "Pinned", the
 * most recently pinned first, ending with a 1px line as the Messenger's do
 * (`home.pinned-chats`), then the others, newest message first. "No chats yet." when there are
 * none; nothing while they load.
 */
export function ChatList({ chats, pins, open, onOpen, onOpenInNewTab }: ChatListProps) {
  if (chats === undefined) return null;
  if (chats.length === 0) {
    return <p className="px-3 text-small text-fg-muted">{homeWords.noChats}</p>;
  }
  const { pinned, others } = pinnedFirst(chats, pins);
  const shared = {
    plain: true,
    ...(open === undefined ? {} : { current: open }),
    onOpen,
    onOpenInNewTab,
  } as const;
  return (
    <>
      {pinned.length === 0 ? null : (
        <div data-pinned-chats="" className="flex flex-col border-b border-border pb-2">
          <h3 className="px-3 pb-1 text-small text-fg-muted">{homeWords.pinned}</h3>
          <List {...shared} label={homeWords.pinned} rows={pinned.map(rowOf)} />
        </div>
      )}
      {others.length === 0 ? null : (
        <List {...shared} label={homeWords.chats} rows={others.map(rowOf)} />
      )}
    </>
  );
}

/**
 * "You can pin up to 3 chats." under "New chat", while the last pin found them all taken. The
 * page's status region reads it out once; this line is no live region, so it isn't read out
 * again, but a screen reader still finds it when it reads the list (WCAG 2.2 SC 1.3.1).
 */
export function PinsFullNote({ full }: { readonly full: boolean }) {
  if (!full) return null;
  return (
    <p data-pins-full="" className="px-3 text-small text-fg-muted">
      {homeWords.pinsFull}
    </p>
  );
}

function rowOf(chat: ListedChat): { readonly id: string; readonly title: string } {
  return { id: chat.id, title: chat.title };
}
