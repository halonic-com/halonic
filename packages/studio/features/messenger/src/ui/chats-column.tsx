import type { MessagingId } from "@halonicjs/ports";
import type { EngineWords } from "@halonicjs/studio-shell";
import { type ReactNode, useCallback, useEffect, useReducer } from "react";
import { pinnedFirst } from "../chat-pins.ts";
import type { FoundChat } from "../chat-search.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";
import { messengerWords } from "../messenger-words.ts";
import type { WaitingCard } from "../needs-you.ts";
import type { AgentPictures } from "./agent-pictures.ts";
import { ListHeader, useChatSearch } from "./chat-search.tsx";
import { ConversationList, type RowMarks } from "./conversation-list.tsx";
import { ChatsLoad } from "./load-states.tsx";
import { NeedsYouEntry } from "./needs-you.tsx";
import { type SharedState, sharedOf } from "./shared-state.ts";
import { TeamList } from "./team-list.tsx";
import { useChatPins } from "./use-chat-pins.tsx";
import { useShared } from "./use-shared-state.tsx";

/** What the last read of the chats gave. */
interface ChatsRead {
  /** Undefined until the first read lands, so the page shows its skeleton, not "No chats yet". */
  readonly rows: readonly ConversationRow[] | undefined;
  /** The listed sources' ids, so pins of another account or a removed connection stay hidden. */
  readonly sources: readonly MessagingId[] | undefined;
  /** Unknown until the first read lands, so the page never flashes "No connections". */
  readonly connected: boolean | undefined;
  /** The last read's failure; a read that lands clears it. */
  readonly failure: unknown;
  /** Grows on each change a source reports, so the list and the open conversation read again. */
  readonly changed: number;
}

/** Before the first read. */
const noRead: ChatsRead = {
  rows: undefined,
  sources: undefined,
  connected: undefined,
  failure: undefined,
  changed: 0,
};

/** Each Messenger's chats as last read, for its list and its page alike. */
const chatsRead = new WeakMap<object, SharedState<ChatsRead>>();

/**
 * The chats the Messenger lists, read when it opens and whenever a source says it changed, whether
 * anything is connected and which sources, and the last read's failure.
 *
 * The page reads them. The list in the window's list column (`reads` false) shows what the page
 * read, so the two never differ and each change is read once; its `readAgain` makes the page read.
 */
export function useChats(messenger: Messenger, reads = true) {
  const [read, setRead] = useShared(sharedOf(chatsRead, messenger, () => noRead));
  const { changed } = read;

  // The same function on every render, so the page's pins (`useChatPinning`) keep theirs.
  const readAgain = useCallback(
    () => setRead((last) => ({ ...last, changed: last.changed + 1 })),
    [setRead],
  );

  useEffect(() => (reads ? messenger.watch(readAgain) : undefined), [messenger, reads, readAgain]);

  useEffect(() => {
    if (!reads) return;
    let current = true;
    Promise.all([messenger.rows(), messenger.sourceIds()]).then(
      ([rows, sources]) => {
        if (!current) return;
        const connected = sources.length > 0;
        setRead((last) => ({ ...last, rows, sources, connected, failure: undefined }));
      },
      (failure: unknown) => {
        console.error("The Messenger couldn't read its chats:", failure);
        if (current) setRead((last) => ({ ...last, failure }));
      },
    );
    return () => {
      current = false;
    };
  }, [messenger, changed, reads, setRead]);

  return { ...read, readAgain };
}

/**
 * The list column's contents: "Chats" with the search icon and **New ▾** (or the open search),
 * the "Needs you" entry, and the chats, or what the search found (HAL-19132); with `team`, the
 * Team below them.
 */
export function ChatsColumn({
  messenger,
  rows,
  connected,
  failure,
  words,
  onRetry,
  selected,
  onSelect,
  pictures,
  waiting,
  needsYou,
  onNeedsYou,
  newMenu,
  team = false,
}: {
  readonly messenger: Messenger;
  readonly rows: readonly ConversationRow[] | undefined;
  readonly connected: boolean | undefined;
  readonly failure: unknown;
  readonly words: EngineWords;
  readonly onRetry: () => void;
  readonly selected: MessagingId | undefined;
  readonly onSelect: (conversation: MessagingId) => void;
  readonly pictures: AgentPictures;
  readonly waiting: readonly WaitingCard[] | undefined;
  /** The "Needs you" panel is open. */
  readonly needsYou: boolean;
  readonly onNeedsYou: () => void;
  readonly newMenu: ReactNode;
  /**
   * Shows the Team below the chats (`messenger.team-list`): only in the Studio window's list
   * column, where it takes the place of the sidebar's Team group.
   */
  readonly team?: boolean;
}) {
  const chatSearch = useChatSearch(messenger, rows);
  // A mark changes only what this device keeps, so the rows draw again without asking the source.
  const [, onMarked] = useReducer((count: number) => count + 1, 0);
  const marks: RowMarks = {
    canMarkUnread: (row) => messenger.canMarkUnread(row),
    onMarkRead: (row) => {
      messenger.markRead(row);
      onMarked();
    },
    onMarkUnread: (row) => {
      messenger.markUnread(row);
      onMarked();
    },
  };
  const found = chatSearch.search === undefined ? undefined : chatSearch.found;
  const pins = useChatPins();
  // A search lists what it found in its own order; otherwise the pinned chats come first.
  const split =
    found === undefined && rows !== undefined ? pinnedFirst(rows, pins?.pinned ?? []) : undefined;
  const manySources = new Set(rows?.map((row) => row.conversation.source)).size > 1;
  return (
    <>
      {/* Also while the chats load, so the list doesn't move once they arrive (motion 7); not over
          "Couldn't load your chats", where nothing can be made yet. */}
      {connected === false || (rows === undefined && failure !== undefined) ? null : (
        <ListHeader
          search={chatSearch.search}
          onSearch={chatSearch.setSearch}
          field={chatSearch.field}
          found={found?.length}
          newMenu={newMenu}
        />
      )}
      <PinsFullNote full={pins?.full === true} />
      {rows === undefined || chatSearch.search !== undefined ? null : (
        <div className="mx-2 mt-2 border-b border-border pb-2">
          <NeedsYouEntry count={waiting?.length ?? 0} current={needsYou} onOpen={onNeedsYou} />
        </div>
      )}
      {/* Only the rows scroll, inside the sidebar; the search and Needs you stay put
          (`messenger.chats-scroll`). */}
      <div data-chats-scroll="" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pt-2">
        <ChatsLoad loaded={rows !== undefined} error={failure} words={words} onRetry={onRetry}>
          <ConversationList
            rows={found === undefined ? (split?.others ?? rows) : found.map((each) => each.row)}
            pinned={split?.pinned ?? []}
            {...(found === undefined
              ? {}
              : { search: { text: chatSearch.search ?? "", lines: linesOf(found) } })}
            onRetry={onRetry}
            selected={selected}
            onSelect={onSelect}
            pictures={pictures}
            now={messenger.now()}
            unread={(row) => messenger.unreadCount(row)}
            marks={marks}
            manySources={manySources}
          />
          <TeamList
            shown={team}
            rows={rows}
            searching={chatSearch.search !== undefined}
            named={manySources}
            pictures={pictures}
            onSelect={onSelect}
          />
        </ChatsLoad>
      </div>
    </>
  );
}

/** The line each found chat shows: the one that holds what was searched for, if any. */
function linesOf(found: readonly FoundChat[]): ReadonlyMap<MessagingId, string> {
  return new Map(
    found.flatMap((each) =>
      each.line === undefined ? [] : [[each.row.conversation.id, each.line] as const],
    ),
  );
}

/**
 * "You can pin up to 3 chats." under the list's header, while the last pin found them all taken.
 * The page's status region reads it out, so this line isn't read again.
 */
function PinsFullNote({ full }: { readonly full: boolean }) {
  if (!full) return null;
  return (
    <p aria-hidden="true" className="px-5 pt-1 text-small text-fg-muted">
      {messengerWords.pinsFull}
    </p>
  );
}
