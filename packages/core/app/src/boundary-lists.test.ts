import { parse } from "@halonicjs/schema-kit";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { changesBetween, ListCursorError, pageOf } from "./boundary-lists.ts";
import {
  type ListChange,
  listChange,
  listPage,
  listRange,
  maxRangeCount,
} from "./boundary-schema.ts";

interface Message {
  readonly id: string;
  readonly text: string;
}

/** What a client holds after applying `change` to `before`: removed, then added in order, then updated. */
function applied(before: readonly Message[], change: ListChange<Message>): Message[] {
  const removed = new Set(change.removed);
  const result = before.filter((item) => !removed.has(item.id));
  for (const { index, item } of change.added) {
    result.splice(index, 0, item);
  }
  const updates = new Map(change.updated.map((item) => [item.id, item]));
  return result.map((item) => updates.get(item.id) ?? item);
}

/** Every order of `items`. */
function orders<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) {
    return [[...items]];
  }
  return items.flatMap((item, index) =>
    orders([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  );
}

const newestFirst: Message[] = [
  { id: "c", text: "third" },
  { id: "b", text: "second" },
  { id: "a", text: "first" },
];

verifies("app.ranged-lists", () => {
  it("reads a range from a position, with cursors both ways", () => {
    const page = pageOf(newestFirst, { from: "index", start: 1, count: 1 });
    expect(page).toEqual({ items: [newestFirst[1]], start: 1, total: 3, newer: "b", older: "b" });
    expect(parse(listPage, page).ok).toBe(true);
  });

  it("reads older and newer than a cursor, leaving out the cursor at the list's end", () => {
    expect(pageOf(newestFirst, { from: "older", cursor: "c", count: 2 })).toEqual({
      items: newestFirst.slice(1),
      start: 1,
      total: 3,
      newer: "b",
    });
    expect(pageOf(newestFirst, { from: "newer", cursor: "a", count: 5 })).toEqual({
      items: newestFirst.slice(0, 2),
      start: 0,
      total: 3,
      older: "b",
    });
  });

  it("answers an empty page past the end", () => {
    expect(pageOf(newestFirst, { from: "index", start: 9, count: 2 })).toEqual({
      items: [],
      start: 3,
      total: 3,
    });
  });

  it("throws a ListCursorError for a cursor the list doesn't hold", () => {
    expect(() => pageOf(newestFirst, { from: "newer", cursor: "z", count: 1 })).toThrow(
      ListCursorError,
    );
  });

  it("refuses a range that asks for too much or nothing", () => {
    expect(parse(listRange, { from: "index", start: 0, count: maxRangeCount }).ok).toBe(true);
    expect(parse(listRange, { from: "index", start: 0, count: maxRangeCount + 1 }).ok).toBe(false);
    expect(parse(listRange, { from: "older", cursor: "a", count: 0 }).ok).toBe(false);
  });

  it("describes a change by id: added with positions, updated and removed", () => {
    const after: Message[] = [
      { id: "d", text: "fourth" },
      { id: "c", text: "third, edited" },
      { id: "a", text: "first" },
    ];
    const change = changesBetween("chat", newestFirst, after);
    expect(change).toEqual({
      list: "chat",
      total: 3,
      added: [{ index: 0, item: after[0] }],
      updated: [after[1]],
      removed: ["b"],
    });
    expect(parse(listChange, change).ok).toBe(true);
  });

  it("reports nothing for an unchanged list", () => {
    expect(changesBetween("chat", newestFirst, [...newestFirst])).toEqual({
      list: "chat",
      total: 3,
      added: [],
      updated: [],
      removed: [],
    });
  });

  it("sends a swapped item as removed and added again", () => {
    const before: Message[] = [
      { id: "a", text: "first" },
      { id: "b", text: "second" },
    ];
    const after = [before[1], before[0]] as Message[];
    const change = changesBetween("chats", before, after);
    expect(change.removed).toHaveLength(1);
    expect(change.added).toHaveLength(1);
    expect(change.updated).toEqual([]);
    expect(applied(before, change)).toEqual(after);
  });

  it("sends an item edited and moved to the top as removed and added with its new content", () => {
    const before: Message[] = [
      { id: "a", text: "first" },
      { id: "b", text: "second" },
      { id: "c", text: "third" },
    ];
    const edited = { id: "c", text: "third, edited" };
    const after = [edited, before[0], before[1]] as Message[];
    const change = changesBetween("inbox", before, after);
    expect(change).toEqual({
      list: "inbox",
      total: 3,
      added: [{ index: 0, item: edited }],
      updated: [],
      removed: ["c"],
    });
    expect(applied(before, change)).toEqual(after);
  });

  it("gives the new list for every order of five items, with some added, edited and removed", () => {
    const before: Message[] = ["a", "b", "c", "d", "e"].map((id) => ({ id, text: id }));
    for (const order of orders(before)) {
      const after = [{ id: "new", text: "new" }, ...order.slice(1)].map((item, index) =>
        index === 2 ? { ...item, text: `${item.text}, edited` } : item,
      );
      expect(applied(before, changesBetween("chats", before, after))).toEqual(after);
    }
  });
});
