import type { Identified, ListChange, ListPage, ListRange } from "./boundary-schema.ts";

/** Thrown when a ranged read names a cursor the list doesn't hold, such as an item deleted meanwhile. */
export class ListCursorError extends Error {
  override name = "ListCursorError";
}

/** Where the slice `[start, end)` of a range begins and ends in a list of `total` items. */
function sliceOf(items: readonly Identified[], range: ListRange): { start: number; end: number } {
  if (range.from === "index") {
    const start = Math.min(range.start, items.length);
    return { start, end: Math.min(start + range.count, items.length) };
  }
  const at = items.findIndex((item) => item.id === range.cursor);
  if (at === -1) {
    throw new ListCursorError(`The list holds no item "${range.cursor}" to read from.`);
  }
  // A list is ordered newest first, so "older" items come after the cursor.
  if (range.from === "older") {
    return { start: at + 1, end: Math.min(at + 1 + range.count, items.length) };
  }
  return { start: Math.max(at - range.count, 0), end: at };
}

/**
 * Reads one range of a list that is already in memory, newest first, such as
 * a filtered view of the Inbox. A service with a bigger store reads the range
 * from the store instead, and answers with the same {@link ListPage}.
 *
 * @throws ListCursorError when the range's cursor is not in the list
 *
 * @example
 * pageOf([{ id: "c" }, { id: "b" }, { id: "a" }], { from: "index", start: 1, count: 1 });
 * // { items: [{ id: "b" }], start: 1, total: 3, newer: "b", older: "b" }
 */
export function pageOf<Item extends Identified>(
  items: readonly Item[],
  range: ListRange,
): ListPage<Item> {
  const { start, end } = sliceOf(items, range);
  const slice = items.slice(start, end);
  const first = slice[0];
  const last = slice.at(-1);
  return {
    items: slice,
    start,
    total: items.length,
    ...(first !== undefined && start > 0 ? { newer: first.id } : {}),
    ...(last !== undefined && end < items.length ? { older: last.id } : {}),
  };
}

/**
 * How a list changed from `before` to `after`, by id, for a change event that
 * doesn't resend the whole list. Items are compared by their plain-data
 * content; a client applies `removed`, then `added` in order, then `updated`.
 *
 * @example
 * changesBetween("inbox", [{ id: "a" }], [{ id: "b" }, { id: "a" }]);
 * // { list: "inbox", total: 2, added: [{ index: 0, item: { id: "b" } }], updated: [], removed: [] }
 */
export function changesBetween<Item extends Identified>(
  list: string,
  before: readonly Item[],
  after: readonly Item[],
): ListChange<Item> {
  const old = new Map(before.map((item) => [item.id, item]));
  const kept = new Set(after.map((item) => item.id));
  const added: { index: number; item: Item }[] = [];
  const updated: Item[] = [];
  after.forEach((item, index) => {
    const previous = old.get(item.id);
    if (previous === undefined) {
      added.push({ index, item });
    } else if (JSON.stringify(previous) !== JSON.stringify(item)) {
      updated.push(item);
    }
  });
  const removed = before.filter((item) => !kept.has(item.id)).map((item) => item.id);
  return { list, total: after.length, added, updated, removed };
}
