// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { PresentationProvider } from "../presentation/presentation.tsx";
import { render, unmountAll } from "../test/render.tsx";
import { List } from "./list.tsx";
import type { ListColumn, ListColumnsRow } from "./list-props.ts";

afterEach(() => {
  vi.useRealTimers();
  unmountAll();
});

const named: readonly ListColumn[] = [
  { kind: "status", key: "status", name: "Status" },
  { kind: "code", key: "run", name: "Run" },
  { kind: "main", name: "What ran" },
  { kind: "text", key: "startedBy", name: "Started by" },
  { kind: "time", key: "when", name: "Started" },
];

const runs: readonly ListColumnsRow[] = [
  { id: "01JD9A", title: "Support reply", cells: { run: { value: "01JD9A" } } },
  { id: "01JD8W", title: "Mail triage", cells: { run: { value: "01JD8W" } } },
];

function renderList(columns: readonly ListColumn[] = named) {
  return render(<List label="Runs" rows={runs} columns={columns} />);
}

/** The container `@list-wide:` measures, which holds the names. */
function namesOf(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('[data-part="column-names"]');
}

/** The names' own row inside it. */
function namesRow(container: HTMLElement): HTMLElement {
  return namesOf(container)?.firstElementChild as HTMLElement;
}

verifies("kit.list-column-names", () => {
  it("draws each column's name over its column, at the column's width", () => {
    const { container } = renderList();
    const row = namesRow(container);
    const parts = Array.from(row.children);
    expect(parts.map((part) => part.textContent)).toEqual([
      "Status",
      "Run",
      "What ran",
      "Started by",
      "Started",
    ]);
    // The rows' own widths (`kit.list-columns`), each name cut with an ellipsis.
    expect(parts.map((part) => part.className)).toEqual([
      "truncate w-30 shrink-0",
      "truncate w-16 shrink-0",
      "truncate min-w-50 flex-1",
      "truncate w-48 shrink-0",
      "truncate w-24 shrink-0 text-right",
    ]);
    const classes = row.className.split(" ");
    expect(classes).toEqual(
      expect.arrayContaining([
        "min-h-9",
        "items-center",
        "gap-3",
        "text-caption",
        "text-fg-subtle",
      ]),
    );
    // A row's own padding, so the first name starts where the first column does.
    expect(classes).toContain("px-4");
  });

  it("shows the names only while the rows draw their columns side by side", () => {
    const { container } = renderList();
    const names = namesOf(container);
    // Measured as a row's main cell is: a container of its own, with the rows' breakpoint.
    expect(names?.className.split(" ")).toContain("@container");
    const classes = namesRow(container).className.split(" ");
    expect(classes).toContain("hidden");
    expect(classes).toContain("@list-wide:flex");
  });

  it("draws a line under the names that forced colours keep", () => {
    const { container } = renderList();
    const classes = namesRow(container).className.split(" ");
    expect(classes).toEqual(expect.arrayContaining(["after:border-b", "after:border-border"]));
    // Cut at the List's edges, so it runs under a checkbox and a More column too.
    expect(namesOf(container)?.parentElement?.className.split(" ")).toContain("overflow-hidden");
  });

  it("hides the names from screen readers and keeps them out of the grid", () => {
    const { container } = renderList();
    const names = namesOf(container);
    expect(names?.getAttribute("aria-hidden")).toBe("true");
    const grid = container.querySelector('[role="grid"]');
    expect(grid?.contains(names)).toBe(false);
    expect(grid?.querySelectorAll('[role="row"], tr')).toHaveLength(2);
    expect(names?.querySelector("[tabindex]")).toBeNull();
  });

  it("stands under the List's heading and above its groups' headings, once", () => {
    const { container } = render(
      <List
        label="Runs"
        columns={named}
        groups={[
          { id: "today", heading: { name: "Today" }, rows: [runs[0] as ListColumnsRow] },
          { id: "yesterday", heading: { name: "Yesterday" }, rows: [runs[1] as ListColumnsRow] },
        ]}
      />,
    );
    expect(container.querySelectorAll('[data-part="column-names"]')).toHaveLength(1);
    const names = namesOf(container) as HTMLElement;
    const grid = container.querySelector('[role="grid"]') as HTMLElement;
    expect(names.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("leaves a column with no name its place", () => {
    const some: readonly ListColumn[] = [
      { kind: "code", key: "run" },
      { kind: "main", name: "What ran" },
    ];
    const { container } = renderList(some);
    const parts = Array.from(namesRow(container).children);
    expect(parts.map((part) => part.textContent)).toEqual(["", "What ran"]);
    expect(parts[0]?.className).toBe("truncate w-16 shrink-0");
  });

  it("starts the names after a checkbox column and ends them before a More column", () => {
    const withMore = runs.map((row) => ({
      ...row,
      more: { label: `More actions for run ${row.id}`, onClick: () => undefined },
    }));
    const { container } = render(
      <List
        label="Runs"
        rows={withMore}
        columns={named}
        onOpen={() => undefined}
        selection={{ selected: new Set<string>(), onToggle: () => undefined }}
      />,
    );
    const names = namesOf(container);
    // As wide as the grid's own checkbox and More columns, so the names are a main cell wide.
    const table = container.querySelector("colgroup");
    expect(names?.previousElementSibling?.className).toBe(
      `shrink-0 ${table?.firstElementChild?.getAttribute("class")}`,
    );
    expect(names?.nextElementSibling?.className).toBe(
      `shrink-0 ${table?.lastElementChild?.getAttribute("class")}`,
    );
    // The checkbox cell holds the left gap, as it does in a row.
    const classes = namesRow(container).className.split(" ");
    expect(classes).toContain("pr-4");
    expect(classes).not.toContain("px-4");
  });

  it("has no spacers in a List without a checkbox or a More column", () => {
    const { container } = renderList();
    const names = namesOf(container);
    expect(names?.previousElementSibling).toBeNull();
    expect(names?.nextElementSibling).toBeNull();
    // A box round all the rows is the List's own, so the names have no edge to leave room for.
    expect(names?.className).not.toContain("border-");
  });

  it("leaves the 1px a main cell gives each edge of a group's box, so the names stay in step", () => {
    const today = { id: "today", heading: { name: "Today" }, rows: runs };
    const bordered = render(<List label="Runs" columns={named} groups={[today]} />);
    // The main cell draws both edges of the box: no checkbox cell before it, no More cell after.
    expect(namesOf(bordered.container)?.className.split(" ")).toEqual(
      expect.arrayContaining(["border-transparent", "border-l", "border-r"]),
    );
    const selectable = render(
      <List
        label="Runs"
        columns={named}
        groups={[today]}
        onOpen={() => undefined}
        selection={{ selected: new Set<string>(), onToggle: () => undefined }}
      />,
    );
    // The checkbox cell draws the left edge, inside its own column.
    const edges = namesOf(selectable.container)?.className.split(" ");
    expect(edges).toContain("border-r");
    expect(edges).not.toContain("border-l");
    // Flush rows draw no box.
    const flush = render(<List label="Runs" columns={named} groups={[today]} flush="rounded" />);
    expect(namesOf(flush.container)?.className).not.toContain("border-");
  });

  it("draws no names when no column has one", () => {
    const unnamed: readonly ListColumn[] = [{ kind: "code", key: "run" }, { kind: "main" }];
    const { container } = renderList(unnamed);
    expect(namesOf(container)).toBeNull();
  });

  it("draws no names on a phone, whose rows always stack their columns", () => {
    const { container } = render(
      <PresentationProvider presentation="phone">
        <List label="Runs" rows={runs} columns={named} />
      </PresentationProvider>,
    );
    expect(namesOf(container)).toBeNull();
  });

  it("draws no names over the Empty state", () => {
    const { container } = render(
      <List label="Runs" rows={[]} columns={named} empty={{ title: "No runs yet" }} />,
    );
    expect(container.textContent).toContain("No runs yet");
    expect(namesOf(container)).toBeNull();
  });

  it("draws no names while the List loads", () => {
    vi.useFakeTimers();
    const { container } = render(
      <List label="Runs" rows={[]} columns={named} loading loadingLabel="Loading runs" />,
    );
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(namesOf(container)).toBeNull();
  });
});
