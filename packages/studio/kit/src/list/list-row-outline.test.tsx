// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { render, unmountAll } from "../test/render.tsx";
import { List } from "./list.tsx";
import type { ListProps, ListRow } from "./list-props.ts";

afterEach(() => {
  unmountAll();
});

const agents: readonly ListRow[] = [
  { id: "sorter", title: "Sorter", meta: "Sorts the inbox" },
  { id: "writer", title: "Writer", meta: "Drafts replies" },
  { id: "checker", title: "Checker" },
];

/** A row's classes, one by one. */
function rowClasses(container: HTMLElement, id: string): string[] {
  const row = container.querySelector(`tr[data-row-id="${id}"]`);
  if (row === null) {
    throw new Error(`No row ${id}`);
  }
  return row.className.split(/\s+/);
}

/** The classes of each of a row's cells that are about its outline, cell by cell. */
function outlineParts(container: HTMLElement, id: string): string[][] {
  const cells = Array.from(container.querySelectorAll(`tr[data-row-id="${id}"] > td`));
  return cells.map((cell) =>
    cell.className.split(/\s+/).filter((name) => name.startsWith("selected-outline-")),
  );
}

const more = { label: "More actions", onClick: () => undefined };

/** A List with Sorter picked and Writer open, in one of its looks. */
function renderList(
  look: Pick<ListProps, "flush" | "plain">,
  cells: "one" | "all" = "one",
): HTMLElement {
  const selection = { selected: new Set(["sorter"]), onToggle: () => undefined };
  const rows = cells === "one" ? agents : agents.map((agent) => ({ ...agent, more }));
  const onOpen = cells === "one" ? {} : { onOpen: () => undefined };
  return render(
    <List
      label="Agents"
      rows={rows}
      current="writer"
      selection={selection}
      {...onOpen}
      {...look}
    />,
  ).container;
}

/** Each look, with the corners its first and its middle row's fill has. */
const looks = [
  { name: "bordered", props: {}, first: ["rounded-tl-md", "rounded-tr-md"], middle: [] },
  { name: "flush", props: { flush: true }, first: [], middle: [] },
  {
    name: "flush rounded",
    props: { flush: "rounded" },
    first: ["rounded-l-sm", "rounded-r-sm"],
    middle: ["rounded-l-sm", "rounded-r-sm"],
  },
  {
    name: "plain",
    props: { plain: true },
    first: ["rounded-l-md", "rounded-r-md"],
    middle: ["rounded-l-md", "rounded-r-md"],
  },
] as const;

verifies("kit.list", () => {
  for (const look of looks) {
    it(`outlines the picked and the open row of a ${look.name} List over their cells, along the fill's corners`, () => {
      const container = renderList(look.props);
      // Sorter, picked, is the first row; Writer, open, a middle one.
      expect(rowClasses(container, "sorter")).toEqual(
        expect.arrayContaining(["selected-forced", "selected-forced-row", ...look.first]),
      );
      expect(rowClasses(container, "writer")).toEqual(
        expect.arrayContaining(["selected-forced", "selected-forced-row", ...look.middle]),
      );
      // A row of one cell: that cell draws all four edges.
      const whole = [["selected-outline-under", "selected-outline-whole"]];
      expect(outlineParts(container, "sorter")).toEqual(whole);
      expect(outlineParts(container, "writer")).toEqual(whole);
      // A row with no outline has no stacking context, corners or edges of its own.
      expect(rowClasses(container, "checker").filter((name) => name !== "")).toEqual(["group"]);
      expect(outlineParts(container, "checker")).toEqual([[]]);
    });
  }

  it("gives a bordered List's open middle row square corners, as its fill's", () => {
    const row = rowClasses(renderList({}), "writer");
    expect(row.some((name) => name.startsWith("rounded"))).toBe(false);
  });

  it("splits the outline over a checkbox cell, the main cell and the More cell", () => {
    const container = renderList({ flush: true }, "all");
    expect(outlineParts(container, "writer")).toEqual([
      ["selected-outline-under", "selected-outline-start"],
      ["selected-outline-under", "selected-outline-middle"],
      ["selected-outline-under", "selected-outline-end"],
    ]);
  });

  it("ends the outline on the main cell after a checkbox, and starts it there before a More cell", () => {
    const selection = { selected: new Set(["sorter"]), onToggle: () => undefined };
    const checked = render(
      <List label="Agents" rows={agents} selection={selection} onOpen={() => undefined} />,
    ).container;
    expect(outlineParts(checked, "sorter")).toEqual([
      ["selected-outline-under", "selected-outline-start"],
      ["selected-outline-under", "selected-outline-end"],
    ]);
    const withMore = render(
      <List label="Agents" rows={agents.map((agent) => ({ ...agent, more }))} current="writer" />,
    ).container;
    expect(outlineParts(withMore, "writer")).toEqual([
      ["selected-outline-under", "selected-outline-start"],
      ["selected-outline-under", "selected-outline-end"],
    ]);
  });
});
