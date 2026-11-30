// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { PresentationProvider } from "../presentation/presentation.tsx";
import { render, unmountAll } from "../test/render.tsx";
import { List } from "./list.tsx";
import type { ListGroup } from "./list-props.ts";
import { SKELETON_AFTER_MS } from "./list-skeleton.tsx";

afterEach(() => {
  vi.useRealTimers();
  unmountAll();
});

const sorter = { id: "sorter", title: "Sorter", meta: "In Draft" };
const writer = { id: "writer", title: "Writer", meta: "Sent nothing" };
const checker = { id: "checker", title: "Checker", meta: "Sent 1 email" };

const today: ListGroup = { id: "2026-11-12", heading: { name: "Today" }, rows: [sorter, writer] };
const yesterday: ListGroup = { id: "2026-11-11", heading: { name: "Yesterday" }, rows: [checker] };

/** The classes of each of a row's cells, in order, one by one: "border-t" mustn't match "before:border-t". */
function cellsOf(container: HTMLElement, id: string): string[][] {
  const cells = Array.from(container.querySelectorAll(`[data-row-id="${id}"] > td`));
  return cells.map((cell) => cell.className.split(/\s+/));
}

/** The classes of a row's first cell. */
function firstCellOf(container: HTMLElement, id: string): string[] {
  const [first] = cellsOf(container, id);
  if (first === undefined) {
    throw new Error(`No row ${id}`);
  }
  return first;
}

/** A box drawn round rows: the bordered List's, or a group's cells drawing its edges. */
const boxSelector = ".rounded-md.border, .border-l.border-border, .border-r.border-border";

const allRows = ["sorter", "writer", "checker"];
const more = { label: "More actions", onClick: () => undefined };

verifies("kit.list-flush-rounded", () => {
  it("draws a line below every row, a group's last too, and none above", () => {
    const { container } = render(
      <List label="Runs" groups={[today, yesterday]} flush="rounded" onOpen={() => undefined} />,
    );
    for (const id of allRows) {
      const main = firstCellOf(container, id);
      expect(main).toEqual(
        expect.arrayContaining(["before:bottom-0", "before:left-4", "before:border-t"]),
      );
      expect(main).not.toContain("before:top-0");
      // The line lies over the focus ring's bottom edge, so it goes while the row has focus.
      expect(main).toContain("row-focus:before:hidden");
    }
    // No box round the List or a group, as a flush List's.
    expect(container.querySelector(boxSelector)).toBeNull();
  });

  it("rounds a row's fill by 8px at both ends", () => {
    const { container } = render(
      <List label="Runs" rows={[sorter, writer]} flush="rounded" onOpen={() => undefined} />,
    );
    for (const id of ["sorter", "writer"]) {
      expect(cellsOf(container, id)).toHaveLength(1);
      expect(firstCellOf(container, id)).toEqual(
        expect.arrayContaining(["rounded-l-sm", "rounded-r-sm", "group-hover:bg-surface-subtle"]),
      );
    }
  });

  it("rounds the first and the last cell of a row with a checkbox and a More button", () => {
    const { container } = render(
      <List
        label="Runs"
        rows={[{ ...sorter, more }, writer]}
        flush="rounded"
        onOpen={() => undefined}
        selection={{ selected: new Set(["sorter"]), onToggle: () => undefined, multiple: true }}
      />,
    );
    const [check, main, end] = cellsOf(container, "sorter");
    expect(check).toContain("rounded-l-sm");
    expect(main).not.toContain("rounded-l-sm");
    expect(main).not.toContain("rounded-r-sm");
    expect(end).toContain("rounded-r-sm");
    // The selected fill is rounded like the hover fill.
    expect(check).toContain("bg-accent-soft");
    // The line starts at 16px under the first cell and runs on under the others, never as a
    // cell's own border, which would bend round its corners.
    expect(check).toEqual(expect.arrayContaining(["before:bottom-0", "before:left-4"]));
    for (const cell of [main, end]) {
      expect(cell).toEqual(expect.arrayContaining(["before:bottom-0", "before:left-0"]));
      expect(cell).not.toContain("border-t");
      expect(cell).not.toContain("border-b");
    }
  });

  it("draws the same line below each skeleton row while it loads", () => {
    vi.useFakeTimers();
    const { container } = render(
      <List label="Runs" rows={[]} flush="rounded" loading loadingLabel="Loading runs" />,
    );
    act(() => {
      vi.advanceTimersByTime(SKELETON_AFTER_MS);
    });
    const rows = Array.from(container.querySelectorAll('[aria-hidden="true"] > div'));
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      expect(row.className.split(/\s+/)).toEqual(
        expect.arrayContaining(["before:bottom-0", "before:left-4", "before:border-t"]),
      );
    }
  });

  it("keeps the rounded look on a phone, and lets a plain List win", () => {
    const phone = render(
      <PresentationProvider presentation="phone">
        <List label="Runs" rows={[sorter, writer]} flush="rounded" onOpen={() => undefined} />
      </PresentationProvider>,
    );
    expect(firstCellOf(phone.container, "sorter")).toContain("rounded-l-sm");
    const plain = render(
      <List label="Runs" rows={[sorter, writer]} flush="rounded" plain onOpen={() => undefined} />,
    );
    const plainCell = firstCellOf(plain.container, "sorter");
    expect(plainCell).toContain("rounded-l-md");
    expect(plainCell).not.toContain("before:border-t");
  });

  it("leaves a flush List as it was: square fills, a line above every row but the first", () => {
    for (const phone of [false, true]) {
      const list = <List label="Runs" rows={[sorter, writer]} flush onOpen={() => undefined} />;
      const { container } = render(
        phone ? <PresentationProvider presentation="phone">{list}</PresentationProvider> : list,
      );
      const first = firstCellOf(container, "sorter");
      const second = firstCellOf(container, "writer");
      expect(first).not.toContain("before:border-t");
      expect(second).toEqual(expect.arrayContaining(["before:top-0", "before:border-t"]));
      for (const cell of [first, second]) {
        expect(cell).not.toContain("rounded-l-sm");
        expect(cell).not.toContain("rounded-r-sm");
      }
      unmountAll();
    }
  });
});
