// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import { settle } from "../source.test-helper.ts";
import {
  agentChange,
  historyRow,
  listColumn,
  openColumnsPage,
  pane,
  press,
  pressEnter,
  pressEscape,
  readmeChange,
  sorterVersion,
} from "../test-support/changes-columns-page.tsx";
import { openItem } from "../test-support/open-item.ts";
import { unmountAll } from "../test-support/render.tsx";

afterEach(unmountAll);

verifies("source-control.list-column", () => {
  it("draws the list alone in the window's list column, and the pane alone in the page", async () => {
    const { root } = await openColumnsPage({ changes: [agentChange, readmeChange], split: true });
    const list = listColumn(root);
    expect(list?.closest("main")).toBeNull();
    expect(list?.querySelector("h2")?.textContent).toBe("Changes");
    expect(list?.querySelector('[data-pane="content"]')).toBeNull();
    const page = root.querySelector("main");
    expect(page?.querySelector('[data-pane="list"]')).toBeNull();
    expect(page?.querySelectorAll("h1")).toHaveLength(1);
    expect(page?.querySelector("h1")?.textContent).toBe("Changes");
    expect(pane(root)?.textContent).toContain("2 items");
  });

  it("opens in the page's pane the row picked in the list column, with focus on its name", async () => {
    const { root } = await openColumnsPage({ changes: [agentChange, readmeChange], split: true });
    openItem(root, "Triage");
    const heading = pane(root)?.querySelector("h2");
    expect(heading?.textContent).toBe("Triage");
    expect(document.activeElement).toBe(heading);
    const current = listColumn(root)?.querySelector('[aria-current="true"]');
    expect(current?.textContent).toContain("Triage");
  });

  it("shows a version picked in History in the pane, and Escape puts focus back on its row", async () => {
    const { root } = await openColumnsPage({
      changes: [agentChange],
      history: [sorterVersion],
      split: true,
    });
    pressEnter(historyRow(root, sorterVersion.name));
    expect(pane(root)?.querySelector("h2")?.textContent).toBe(sorterVersion.name);
    pressEscape();
    expect(document.activeElement).toBe(historyRow(root, sorterVersion.name));
  });

  it("shows a folder without history in the list column, and the pane shows Changes alone", async () => {
    const { root } = await openColumnsPage({ read: { kind: "not-a-repository" }, split: true });
    expect(listColumn(root)?.textContent).toContain("Keep a history of your work");
    const page = root.querySelector("main");
    expect(page?.querySelectorAll("h1")).toHaveLength(1);
    expect(page?.querySelector("h1")?.textContent).toBe("Changes");
    expect(pane(root)?.querySelector("h2")?.textContent).toBe("Changes");
    expect(page?.textContent).not.toContain("items");
    expect(page?.textContent).not.toContain("Nothing has changed since your last version.");
  });

  it.each([
    ["a folder without history", { kind: "not-a-repository" }, "Keep a history of your work"],
    ["a computer without git", { kind: "no-git" }, "Halonic needs git to keep versions."],
  ] as const)("draws %s plain in the list column, at its own height", async (_, read, title) => {
    const { root } = await openColumnsPage({ read, split: true });
    const column = listColumn(root);
    // No wash or tile beside the pane's own wash (HAL-21625).
    expect(column?.querySelector(".bg-halo-wash")).toBeNull();
    const titleLine = [...(column?.querySelectorAll("p") ?? [])].find(
      (line) => line.textContent === title,
    );
    expect(titleLine).toBeDefined();
    // The Empty state fills its parent's height: in its own box, not the column's, so the lines
    // under it stay in the window.
    const state = titleLine?.closest(".min-h-full");
    expect(state?.parentElement?.className).toContain("*:min-h-0");
    expect(state?.parentElement).not.toBe(column);
  });

  it("puts why Turn on history failed straight under the button in the list column", async () => {
    const { fake, root } = await openColumnsPage({
      read: { kind: "not-a-repository" },
      split: true,
    });
    fake.failTurnOn(new Error("git init failed"));
    const column = listColumn(root);
    // The button holds its busy label too, so its text starts with its name.
    const turnOn = [...(column?.querySelectorAll<HTMLElement>("button") ?? [])].find((button) =>
      button.textContent?.startsWith("Turn on history"),
    );
    await act(async () => {
      turnOn?.click();
      await settle();
    });
    const alert = column?.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't turn on history.");
    const parts = [...(alert?.parentElement?.children ?? [])];
    expect(parts.map((part) => part.textContent)).toEqual([
      expect.stringContaining("Turn on history"),
      "History is off. Everything you save is used right away.",
      alert?.textContent,
    ]);
  });

  it("lets a row's kind and sentence take two lines in the list column, and its name one", async () => {
    const { root } = await openColumnsPage({ changes: [agentChange], split: true });
    const row = listColumn(root)?.querySelector<HTMLElement>('td[role="gridcell"]');
    const lines = [...(row?.querySelectorAll<HTMLElement>(".line-clamp-2") ?? [])];
    expect(lines).toHaveLength(1);
    expect(lines[0]?.textContent).toBe("Agent · Model: claude → gpt");
    expect(row?.querySelector(".truncate")?.textContent).toBe("Triage");
  });

  it("puts focus on the page's h1 when the last item is undone in the pane", async () => {
    const { fake, root } = await openColumnsPage({ changes: [agentChange], split: true });
    const page = openItem(root, "Triage");
    fake.answer({ kind: "ready", changes: [] });
    await press(page, "Undo these changes");
    // The list column's effect runs first; its `h2` must not take the focus (HAL-21613).
    const heading = root.querySelector("main h1");
    expect(heading?.textContent).toBe("Changes");
    expect(document.activeElement).toBe(heading);
  });
});
