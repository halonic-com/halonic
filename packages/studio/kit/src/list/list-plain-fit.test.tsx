// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { Avatar } from "../avatar/avatar.tsx";
import { render, unmountAll } from "../test/render.tsx";
import { List } from "./list.tsx";
import type { ListRow } from "./list-props.ts";

afterEach(unmountAll);

const refund: ListRow = {
  id: "refund",
  title: "Approve the refund for the Acme order from last week",
  meta: "Support reply · run 891b5a · a person step",
  metaEnd: " · Waiting 1 h",
  wrapTitle: true,
  wrapMeta: true,
  // A sidebar row has a picture; a row without one is the 56px row (`kit.plain-row-size`).
  avatar: <Avatar name="Acme" size="sidebar" />,
};

/** The row's main cell, its text column's title and meta line, in a plain List or not. */
function rowParts(row: ListRow, plain: boolean) {
  const { container } = render(
    <List label="Needs you" rows={[row]} onOpen={() => undefined} plain={plain} />,
  );
  const inside = container.querySelector('[role="gridcell"]')?.firstElementChild;
  // A plain row with an end column holds its text in a box with that column.
  const text = inside?.querySelector(":scope > .flex-col, :scope > div > .flex-col");
  const [title, meta] = Array.from(text?.children ?? []);
  return { cell: container.querySelector('[role="gridcell"]'), inside, title, meta };
}

const classesOf = (element: Element | null | undefined) => element?.className.split(" ") ?? [];

verifies("kit.plain-row-fit", () => {
  it("clamps a plain row's title to two 20px lines and keeps its meta line on one", () => {
    const { inside, title, meta } = rowParts(refund, true);
    expect(classesOf(title)).toEqual(expect.arrayContaining(["line-clamp-2", "leading-5"]));
    expect(classesOf(meta)).not.toContain("line-clamp-2");
    expect(meta?.querySelector("span")?.className).toContain("truncate");
    // 6px above and below and the text's 60px: exactly 72px, not a minimum, and a short title centred.
    expect(classesOf(inside)).toEqual(expect.arrayContaining(["h-row", "py-1.5", "items-center"]));
    expect(classesOf(inside)).not.toContain("min-h-row");
  });

  it.each<[string, Partial<ListRow>]>([
    ["a part under its meta line", { under: <span>Two files</span> }],
    ["text buttons", { actions: [{ label: "Retry", onClick: () => undefined }] }],
    ["wrap", { wrap: true }],
    [
      "an error, whose reason is never cut",
      { error: { reason: "The run stopped.", chip: "Failed" } },
    ],
  ])("lets a plain row with %s grow rather than spill over the next row", (_, extra) => {
    const { inside } = rowParts({ ...refund, ...extra }, true);
    expect(classesOf(inside)).toEqual(expect.arrayContaining(["min-h-row", "py-1.5"]));
    expect(classesOf(inside)).not.toContain("h-row");
  });

  it("keeps the whole title and line in what screen readers hear", () => {
    const { cell } = rowParts(refund, true);
    expect(cell?.textContent).toContain(
      "Approve the refund for the Acme order from last weekSupport reply · run 891b5a · a person step · Waiting 1 h",
    );
  });

  it("wraps a plain icon row's meta line onto two lines, and lets the row grow from 56px", () => {
    const triage: ListRow = {
      id: "triage",
      title: "Triage",
      meta: "Agent · Instructions edited: 1 sentence changed",
      icon: <span>A</span>,
      wrapMeta: true,
    };
    const { inside, title, meta } = rowParts(triage, true);
    expect(classesOf(meta)).toEqual(expect.arrayContaining(["line-clamp-2", "wrap-break-word"]));
    expect(classesOf(meta)).not.toContain("truncate");
    expect(classesOf(title)).toContain("truncate");
    expect(classesOf(inside)).toEqual(expect.arrayContaining(["min-h-14", "py-1.5"]));
    expect(classesOf(inside)).not.toContain("h-row");
  });

  it("lets a row that isn't plain wrap as before", () => {
    const { title, meta } = rowParts(refund, false);
    expect(classesOf(title)).toContain("wrap-break-word");
    expect(classesOf(title)).not.toContain("line-clamp-2");
    expect(classesOf(meta)).toContain("line-clamp-2");
  });
});

verifies("kit.plain-row-size", () => {
  it("gives a plain row its exact height, and lets one with a part under it grow from there", () => {
    expect(classesOf(rowParts(refund, true).inside)).toContain("h-row");
    const grown = classesOf(rowParts({ ...refund, under: <span>Two files</span> }, true).inside);
    expect(grown).toEqual(expect.arrayContaining(["min-h-row", "py-1.5"]));
    expect(grown).not.toContain("h-row");
  });
});

verifies("kit.list-meta-end", () => {
  it("cuts only the text before the end on a one-line meta line", () => {
    const { meta } = rowParts(refund, true);
    const [text, end] = Array.from(meta?.children ?? []);
    expect(classesOf(text)).toEqual(expect.arrayContaining(["min-w-0", "truncate"]));
    expect(end?.textContent).toBe(" · Waiting 1 h");
    expect(classesOf(end)).toEqual(expect.arrayContaining(["shrink-0", "whitespace-pre"]));
  });

  it("makes the end part of the text when the meta line wraps", () => {
    const { meta } = rowParts(refund, false);
    expect(meta?.children).toHaveLength(0);
    expect(meta?.textContent).toBe("Support reply · run 891b5a · a person step · Waiting 1 h");
  });

  it("drops the end when an error's reason takes the line's place", () => {
    const { meta } = rowParts(
      { ...refund, error: { reason: "The run stopped.", chip: "Failed" } },
      true,
    );
    expect(meta?.textContent).toBe("The run stopped.");
    expect(meta?.querySelector('[data-part="meta-end"]')).toBeNull();
  });
});
