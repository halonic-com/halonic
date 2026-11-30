import {
  changesBetween,
  type ListChange,
  type ListPage,
  type ListRange,
  pageOf,
} from "@halonicjs/app";
import type { Message, MessagingId } from "@halonicjs/ports";
import type { ConversationRow, Messenger, MessengerTab } from "./messenger.ts";

/**
 * A row of the Messenger's list as a ranged read gives it: the row, with an id made of its chat's
 * source and id, since two sources can reuse a chat's id.
 */
export type ListedRow = ConversationRow & { readonly id: string };

/**
 * The Messenger's lists read a range at a time, for a renderer that shows "rows 200–260" or
 * "messages older than this one" rather than a whole list, and their changes as ids and changed
 * items rather than the whole list again. Every range is newest first, as the app boundary's
 * ranged reads are (`pageOf`): a chat's messages too, so `older` reads further back.
 *
 * @example
 * const lists = new MessengerLists(messenger);
 * const page = await lists.rows("all", { from: "index", start: 0, count: 50 });
 * const stop = lists.watchRows("all", (change) => apply(change));
 */
export class MessengerLists {
  private readonly messenger: Messenger;

  constructor(messenger: Messenger) {
    this.messenger = messenger;
  }

  /** One range of a tab's rows, newest first. */
  async rows(tab: MessengerTab, range: ListRange): Promise<ListPage<ListedRow>> {
    return pageOf(listed(await this.messenger.rows(tab)), range);
  }

  /** One range of a chat's messages, newest first. */
  async messages(conversation: MessagingId, range: ListRange): Promise<ListPage<Message>> {
    const messages = await this.messenger.messages(conversation);
    return pageOf([...messages].reverse(), range);
  }

  /**
   * Calls `listener` with how a tab's rows changed, by id, each time a source changes, until the
   * returned function is called. Reads in flight land in order; a failed read is logged and the
   * next change reads again.
   */
  watchRows(tab: MessengerTab, listener: (change: ListChange<ListedRow>) => void): () => void {
    let shown: readonly ListedRow[] | undefined;
    let stopped = false;
    let reading = Promise.resolve();
    const readAgain = () => {
      reading = reading.then(async () => {
        try {
          const rows = listed(await this.messenger.rows(tab));
          if (stopped) return;
          const change = changesBetween(`messenger.rows.${tab}`, shown ?? [], rows);
          shown = rows;
          if (change.added.length + change.updated.length + change.removed.length > 0) {
            listener(change);
          }
        } catch (error: unknown) {
          console.error("The Messenger couldn't read its chats again:", error);
        }
      });
    };
    readAgain();
    const stopWatching = this.messenger.watch(readAgain);
    return () => {
      stopped = true;
      stopWatching();
    };
  }
}

function listed(rows: readonly ConversationRow[]): ListedRow[] {
  return rows.map((row) => ({
    ...row,
    id: JSON.stringify([row.conversation.source, row.conversation.id]),
  }));
}
