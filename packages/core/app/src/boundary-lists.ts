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
 * Which of `positions` (each item's place in the old list, in the new list's
 * order) form the longest run that is still in order: those items stay where
 * they are, every other kept item has moved.
 */
function longestInOrder(positions: readonly number[]): Set<number> {
  // Patience sorting: `tails[k]` is the index (into `positions`) of the
  // smallest last position of an in-order run of length k + 1.
  const tails: number[] = [];
  const previous: number[] = [];
  positions.forEach((position, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((positions[tails[middle] ?? 0] ?? 0) < position) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    previous[index] = low > 0 ? (tails[low - 1] ?? -1) : -1;
    tails[low] = index;
  });
  const staying = new Set<number>();
  for (let index = tails.at(-1) ?? -1; index !== -1; index = previous[index] ?? -1) {
    staying.add(index);
  }
  return staying;
}

/**
 * How a list changed from `before` to `after`, by id, for a change event that
 * doesn't resend the whole list. Items are compared by their plain-data
 * content. A kept item whose order among the kept items changed, such as one
 * that rose to the top of a list sorted by time, is sent as removed and added
 * again; the longest run of kept items still in order stays in place. A
 * client applies `removed`, then `added` in order, then `updated`, and has
 * `after`.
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
  const oldPlace = new Map(before.map((item, index) => [item.id, index]));
  const keptInNewOrder = after.flatMap((item) => {
    const place = oldPlace.get(item.id);
    return place === undefined ? [] : [{ item, place }];
  });
  const staying = longestInOrder(keptInNewOrder.map(({ place }) => place));
  const moved = new Set(
    keptInNewOrder.filter((_kept, order) => !staying.has(order)).map(({ item }) => item.id),
  );
  const kept = new Set(keptInNewOrder.map(({ item }) => item.id));
  const added: { index: number; item: Item }[] = [];
  const updated: Item[] = [];
  after.forEach((item, index) => {
    const place = oldPlace.get(item.id);
    if (place === undefined || moved.has(item.id)) {
      added.push({ index, item });
    } else if (JSON.stringify(before[place]) !== JSON.stringify(item)) {
      updated.push(item);
    }
  });
  const removed = before
    .filter((item) => !kept.has(item.id) || moved.has(item.id))
    .map((item) => item.id);
  return { list, total: after.length, added, updated, removed };
}
