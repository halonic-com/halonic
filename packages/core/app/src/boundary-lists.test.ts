import { parse } from "@halonicjs/schema-kit";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { changesBetween, ListCursorError, pageOf } from "./boundary-lists.ts";
import { listChange, listPage, listRange, maxRangeCount } from "./boundary-schema.ts";

interface Message {
  readonly id: string;
  readonly text: string;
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
});
