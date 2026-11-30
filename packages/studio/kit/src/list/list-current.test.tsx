// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { click, render, unmountAll } from "../test/render.tsx";
import { List } from "./list.tsx";
import type { ListRow } from "./list-props.ts";

afterEach(() => {
  unmountAll();
});

const agents: readonly ListRow[] = [
  { id: "sorter", title: "Sorter", meta: "Sorts the inbox" },
  { id: "writer", title: "Writer", meta: "Drafts replies" },
  { id: "checker", title: "Checker" },
];

function rowsIn(container: HTMLElement): HTMLTableRowElement[] {
  return Array.from(container.querySelectorAll("tr"));
}

function classesOf(element: Element | null | undefined): string[] {
  return (element?.className ?? "").split(" ");
}

function mainCell(container: HTMLElement, index: number): HTMLElement {
  return rowsIn(container)[index]?.querySelector('[role="gridcell"]') as HTMLElement;
}

verifies("kit.list", () => {
  it("shows the current row on the muted fill with no bar, with aria-current and no checkbox, and still opens rows", async () => {
    const onOpen = vi.fn();
    const { container } = render(
      <List label="Inbox" rows={agents} onOpen={onOpen} current="writer" />,
    );
    expect(rowsIn(container)[1]?.getAttribute("aria-current")).toBe("true");
    // Also on the cell that takes focus, so a screen reader says it.
    expect(mainCell(container, 1).getAttribute("aria-current")).toBe("true");
    expect(mainCell(container, 0).hasAttribute("aria-current")).toBe(false);
    // The open row's look, as a plain List's: the grey tint, no blue fill or bar (HAL-22137).
    expect(classesOf(mainCell(container, 1))).toContain("bg-surface-muted");
    expect(classesOf(mainCell(container, 1))).not.toContain("bg-accent-soft");
    expect(classesOf(mainCell(container, 1))).not.toContain("selected-bar");
    // Forced colours drop the fill, so the row keeps its outline there.
    expect(classesOf(rowsIn(container)[1])).toContain("selected-forced");
    expect(rowsIn(container)[0]?.hasAttribute("aria-current")).toBe(false);
    expect(rowsIn(container)[0]?.hasAttribute("aria-selected")).toBe(false);
    expect(classesOf(mainCell(container, 0))).not.toContain("bg-surface-muted");
    expect(classesOf(rowsIn(container)[0])).not.toContain("selected-forced");
    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    act(() => mainCell(container, 1).focus());
    act(() => {
      mainCell(container, 1).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    });
    await click(mainCell(container, 2));
    expect(onOpen.mock.calls).toEqual([["writer"], ["checker"]]);
  });

  it("keeps the current row apart from the selection: it isn't selected or ticked", () => {
    const { container } = render(
      <List
        label="Inbox"
        rows={agents}
        onOpen={() => {}}
        current="writer"
        selection={{ selected: new Set(["checker"]), onToggle: () => {} }}
      />,
    );
    const boxes = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    );
    expect(rowsIn(container)[1]?.getAttribute("aria-current")).toBe("true");
    expect(rowsIn(container)[1]?.getAttribute("aria-selected")).toBe("false");
    expect(boxes[1]?.checked).toBe(false);
    // "Open" and "picked" look different: the grey tint for the one, the blue fill and bar for the other.
    expect(classesOf(rowsIn(container)[1]?.querySelector("td"))).toContain("bg-surface-muted");
    expect(classesOf(rowsIn(container)[1]?.querySelector("td"))).not.toContain("selected-bar");
    expect(rowsIn(container)[2]?.getAttribute("aria-selected")).toBe("true");
    expect(boxes[2]?.checked).toBe(true);
    expect(classesOf(rowsIn(container)[2]?.querySelector("td"))).toEqual(
      expect.arrayContaining(["bg-accent-soft", "selected-bar"]),
    );
  });

  it("keeps the picked look on a row that is both picked and current", () => {
    const { container } = render(
      <List
        label="Inbox"
        rows={agents}
        current="writer"
        selection={{ selected: new Set(["writer"]), onToggle: () => {} }}
      />,
    );
    expect(rowsIn(container)[1]?.getAttribute("aria-current")).toBe("true");
    expect(rowsIn(container)[1]?.getAttribute("aria-selected")).toBe("true");
    expect(classesOf(mainCell(container, 1))).toEqual(
      expect.arrayContaining(["bg-accent-soft", "selected-bar"]),
    );
    expect(classesOf(mainCell(container, 1))).not.toContain("bg-surface-muted");
  });
});
