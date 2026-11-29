// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import type { Version } from "../api.ts";
import { ChangesList } from "../changes-list.ts";
import { fakeSource, settle } from "../source.test-helper.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { ChangesView } from "./changes-page.tsx";

afterEach(unmountAll);

const versions: Version[] = ["v3", "v2", "v1"].map((id, index) => ({
  id,
  name: `Version ${3 - index}`,
  notes: "",
  author: "Sam Lee",
  at: Date.now() - 60_000 - index * 1000,
  files: [],
}));

async function openPage() {
  const fake = fakeSource({
    kind: "ready",
    changes: [
      { path: "agents/triage.agent.yaml", status: "modified", staged: false },
      { path: "workflows/intake.workflow.yaml", status: "modified", staged: false },
      { path: "README.md", status: "modified", staged: false },
    ],
  });
  fake.setHistory(versions);
  const root = render(<ChangesView list={new ChangesList(fake.source)} />);
  await act(settle);
  return root;
}

const classesOf = (element: Element | null | undefined) => element?.className.split(" ") ?? [];

/** The main cells of the rows whose text holds one of `names`. */
function cellsOf(root: HTMLElement, names: readonly string[]): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('tr[data-row-id] [role="gridcell"]')].filter(
    (cell) => names.some((name) => cell.textContent?.includes(name)),
  );
}

/**
 * Each row is rounded with no line, and at least 56px high with 6px above and below. A row's ⋮
 * is a cell of its own after the main cell, and rounds the row's end, so only the start is checked.
 */
function expectPlainRows(cells: readonly HTMLElement[]) {
  expect(cells.length).toBeGreaterThan(0);
  for (const cell of cells) {
    expect(classesOf(cell)).toContain("rounded-l-md");
    expect(cell.className).not.toMatch(/border-t/);
    expect(classesOf(cell.firstElementChild)).toEqual(
      expect.arrayContaining(["min-h-14", "py-1.5"]),
    );
  }
}

verifies("source-control.plain-lists", () => {
  it("draws the changes as plain rows, with the count at the end of the heading's line", async () => {
    const root = await openPage();
    expectPlainRows(cellsOf(root, ["Triage", "README.md"]));
    const heading = [...root.querySelectorAll("h2")].find((element) =>
      element.textContent?.startsWith("Since your last version"),
    );
    expect(heading?.textContent).toBe("Since your last version, 3 items");
    expect(classesOf(heading)).toContain("justify-between");
    expect(classesOf(heading?.firstElementChild)).not.toContain("truncate");
  });

  it("starts the heading at the plain rows' 12px inset when only Other files changed", async () => {
    const fake = fakeSource({
      kind: "ready",
      changes: [{ path: "README.md", status: "modified", staged: false }],
    });
    const root = render(<ChangesView list={new ChangesList(fake.source)} />);
    await act(settle);
    const heading = [...root.querySelectorAll("h2")].find((element) =>
      element.textContent?.startsWith("Since your last version"),
    );
    expect(heading?.textContent).toBe("Since your last version, 1 item");
    expect(classesOf(heading)).toContain("px-3");
    expect(classesOf(heading)).not.toContain("px-4");
    expect(classesOf(cellsOf(root, ["README.md"])[0]?.firstElementChild)).toContain("px-3");
  });

  it("draws History's versions as plain rows", async () => {
    const root = await openPage();
    expectPlainRows(cellsOf(root, ["Version 3", "Version 1"]));
  });
});
