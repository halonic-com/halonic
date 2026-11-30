import {
  changesBetween,
  type ListChange,
  type ListPage,
  type ListRange,
  pageOf,
} from "@halonicjs/app";
import type { RunSummary } from "@halonicjs/events";
import { type AfterAnswer, afterAnswer } from "./decide.ts";
import type { Inbox } from "./inbox.ts";
import { type InboxItem, isRunItem, type RunItem } from "./inbox-items.ts";
import { approvalTitle } from "./plain/approval-text.ts";
import { proposalTitle } from "./plain/proposal-text.ts";

/** The name of the Inbox's list in a {@link ListChange}. */
export const inboxListName = "inbox";

/** One Inbox item as plain data, for a renderer that reads the Inbox by range. */
export interface InboxRow {
  /**
   * Unique in the Inbox: the item's key, and for a wait also when it began (`<run>:<state>@<time>`),
   * so a later wait at the same step is a new row and an answer by the old id is refused.
   */
  readonly id: string;
  readonly kind: InboxItem["kind"];
  /** The row's title, as the Inbox page shows it. */
  readonly title: string;
  /** The run the item belongs to; `null` for a setup item. */
  readonly runId: string | null;
  /** ISO time the item started waiting, or for a setup item when it last changed. */
  readonly since: string;
}

/** Which part of the Inbox a range reads: every item, or those of one kind. */
export interface InboxView {
  readonly kind?: InboxItem["kind"];
}

/** What an answer did: the item it answered and what its run did next. */
export interface AnswerSent {
  readonly id: string;
  readonly after: AfterAnswer;
}

/** Thrown when an answer names an item that doesn't wait for one now, such as one answered meanwhile. */
export class InboxItemGoneError extends Error {
  override name = "InboxItemGoneError";
}

/**
 * The Inbox for a renderer that is not the desktop's screens, such as a phone or a headless test:
 * its items as plain rows read by range, its changes by id, and Approve and Reject by id. It reads
 * and answers the same {@link Inbox} the screens do (`inbox.ranged-reads`).
 */
export interface InboxReader {
  /** One range of the view, newest first. @throws ListCursorError when the range's cursor is gone */
  page(range: ListRange, view?: InboxView): ListPage<InboxRow>;
  /** Calls `listener` with each change to the whole list, by id. Returns a function that stops it. */
  subscribe(listener: (change: ListChange<InboxRow>) => void): () => void;
  /** Approves the item. @throws InboxItemGoneError when it doesn't wait for an answer */
  approve(id: string): Promise<AnswerSent>;
  /** Rejects the item, which dismisses it. @throws InboxItemGoneError when it doesn't wait for an answer */
  reject(id: string): Promise<AnswerSent>;
}

function titleOf(item: InboxItem): string {
  if (item.kind === "approval") return approvalTitle(item);
  if (item.kind === "proposal") return proposalTitle(item);
  return item.title;
}

/**
 * A row's id. A wait's key is `<run>:<state>`, which a run that waits at the same step again keeps,
 * so its id adds when the wait began: an answer by id then reaches only the wait the renderer read.
 */
function rowId(item: InboxItem): string {
  return item.kind === "wait" ? `${item.key}@${item.waitingAt}` : item.key;
}

/** An item as an {@link InboxRow}. */
export function inboxRow(item: InboxItem): InboxRow {
  return {
    id: rowId(item),
    kind: item.kind,
    title: titleOf(item),
    runId: item.kind === "setup" ? null : item.runId,
    since: item.kind === "setup" ? item.changedAt : item.since,
  };
}

/**
 * An {@link InboxReader} over `inbox`.
 *
 * @example
 * const reader = inboxReader(inbox);
 * const { items } = reader.page({ from: "index", start: 0, count: 50 }, { kind: "approval" });
 * await reader.approve(items[0].id);
 */
export function inboxReader(inbox: Inbox): InboxReader {
  const rows = () => inbox.state.items.map(inboxRow);
  const waitingItem = (id: string): RunItem => {
    const item = inbox.state.items.find((each) => rowId(each) === id);
    if (item === undefined || !isRunItem(item)) {
      throw new InboxItemGoneError(`No item "${id}" waits for an answer in the Inbox.`);
    }
    return item;
  };
  const answered = async (id: string, run: Promise<RunSummary>): Promise<AnswerSent> => ({
    id,
    after: afterAnswer(await run),
  });
  return {
    page: (range, view = {}) => {
      const all = rows();
      return pageOf(
        view.kind === undefined ? all : all.filter((row) => row.kind === view.kind),
        range,
      );
    },
    subscribe: (listener) => {
      let before = rows();
      return inbox.subscribe(() => {
        const after = rows();
        const change = changesBetween(inboxListName, before, after);
        before = after;
        const changed = change.added.length + change.updated.length + change.removed.length > 0;
        if (changed) listener(change);
      });
    },
    approve: async (id) => answered(id, inbox.decisions.approve(waitingItem(id))),
    reject: async (id) => answered(id, inbox.decisions.reject(waitingItem(id))),
  };
}
