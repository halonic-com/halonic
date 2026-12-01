// @vitest-environment jsdom
import type { ItemRef, PlaceSlotProps, WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChangesList, ChangesListService } from "../changes-list.ts";
import { fakeSource, settle } from "../source.test-helper.ts";
import {
  historyRow,
  openColumnsPage,
  pane,
  sorterVersion,
} from "../test-support/changes-columns-page.tsx";
import { installFakePopover } from "../test-support/popover.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { ChangesListColumn, ChangesPage, ChangesView } from "./changes-page.tsx";

let removePopover = () => {};
beforeEach(() => {
  removePopover = installFakePopover();
});
afterEach(() => {
  unmountAll();
  removePopover();
});

const agentPath = "agents/triage.agent.yaml";
const triage: ItemRef = { kind: "agent", hub: "", id: "triage" };

function changesSource() {
  const fake = fakeSource({
    kind: "ready",
    changes: [
      { path: agentPath, status: "modified", staged: false },
      { path: "README.md", status: "modified", staged: false },
    ],
  });
  fake.setTexts(agentPath, {
    before: "id: triage\nname: Triage\nmodel: claude\n",
    after: "id: triage\nname: Triage\nmodel: gpt\n",
  });
  fake.setTexts("README.md", { before: "a\n", after: "b\n" });
  return fake.source;
}

function rowIn(root: HTMLElement) {
  return (name: string) => {
    const cell = [...root.querySelectorAll<HTMLElement>('td[role="gridcell"]')].find((each) =>
      each.textContent?.startsWith(name),
    );
    if (cell === undefined) throw new Error(`no row named ${name}`);
    return cell;
  };
}

async function openPage() {
  const inNewTab: ItemRef[] = [];
  const root = render(
    <ChangesView
      list={new ChangesList(changesSource())}
      openItemInNewTab={(item) => inNewTab.push(item)}
    />,
  );
  await act(settle);
  const row = rowIn(root);
  /** The name of the item whose What changed is open, or `undefined` while the list shows. */
  const whatChanged = () =>
    [...root.querySelectorAll("h1, h2")].find((heading) =>
      ["Triage", "README.md"].includes(heading.textContent ?? ""),
    )?.textContent;
  return { root, row, inNewTab, whatChanged };
}

/** A click as the browser sends it: `click` for the main button, `auxclick` for the middle one. */
function press(target: HTMLElement, type: "click" | "auxclick", init: MouseEventInit = {}) {
  act(() => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
  });
}

const newTabClicks: readonly (readonly [string, "click" | "auxclick", MouseEventInit])[] = [
  ["a Ctrl-click", "click", { ctrlKey: true }],
  ["a Cmd-click", "click", { metaKey: true }],
  ["a middle click", "auxclick", { button: 1 }],
];

verifies("source-control.change-list-new-tab", () => {
  describe("a Changes row", () => {
    it.each(newTabClicks)(
      "opens the item in a new tab on %s and leaves What changed closed",
      async (_name, type, init) => {
        const page = await openPage();
        press(page.row("Triage"), type, init);
        expect(page.inNewTab).toEqual([triage]);
        expect(page.whatChanged()).toBeUndefined();
      },
    );

    it("still opens What changed on a plain click, and no tab", async () => {
      const page = await openPage();
      press(page.row("Triage"), "click");
      expect(page.whatChanged()).toBe("Triage");
      expect(page.inNewTab).toEqual([]);
    });

    it.each([
      ["the window's list column", (slot: PlaceSlotProps) => <ChangesListColumn {...slot} />],
      ["the page", (slot: PlaceSlotProps) => <ChangesPage {...slot} listInFrame={false} />],
    ] as const)("opens the tab through the window's opener from %s", async (_name, view) => {
      const inNewTab: ItemRef[] = [];
      const list = new ChangesList(changesSource());
      const services = {
        get: (key: unknown) => (key === ChangesListService ? list : undefined),
        find: () => undefined,
      };
      const context = {
        services,
        openItemInNewTab: (item: ItemRef) => inNewTab.push(item),
      } as unknown as WorkspaceContext;
      const root = render(view({ context, open: undefined, setOpen: () => undefined }));
      await act(settle);
      press(rowIn(root)("Triage"), "click", { ctrlKey: true });
      expect(inNewTab).toEqual([triage]);
    });

    it("opens nothing for a file no kind places", async () => {
      const page = await openPage();
      for (const [, type, init] of newTabClicks) press(page.row("README.md"), type, init);
      expect(page.inNewTab).toEqual([]);
      expect(page.whatChanged()).toBeUndefined();
    });
  });

  describe("a version's row in History", () => {
    it("opens nothing on a Ctrl-click, a Cmd-click or a middle click", async () => {
      const { root } = await openColumnsPage({ history: [sorterVersion] });
      const row = historyRow(root, sorterVersion.name);
      if (row === undefined) throw new Error("no row for the version");
      for (const [, type, init] of newTabClicks) press(row, type, init);
      expect(pane(root)?.textContent ?? "").not.toContain(sorterVersion.name);
      // A plain click still opens it, so the row and the pane above are the right ones.
      press(row, "click");
      await act(settle);
      expect(pane(root)?.textContent).toContain(sorterVersion.name);
    });
  });
});

/** A key on the focused row, as the browser sends it. */
function pressKey(target: HTMLElement, init: KeyboardEventInit) {
  act(() => {
    target.focus();
    target.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
    );
  });
}

const newTabKeys: readonly (readonly [string, KeyboardEventInit])[] = [
  ["Ctrl Enter", { key: "Enter", ctrlKey: true }],
  ["Cmd Enter", { key: "Enter", metaKey: true }],
];

verifies("source-control.change-list-new-tab-key", () => {
  describe("a Changes row", () => {
    it.each(newTabKeys)(
      "opens the item in a new tab on %s and leaves What changed closed",
      async (_name, init) => {
        const page = await openPage();
        pressKey(page.row("Triage"), init);
        expect(page.inNewTab).toEqual([triage]);
        expect(page.whatChanged()).toBeUndefined();
      },
    );

    it("still opens What changed on a plain Enter, and no tab", async () => {
      const page = await openPage();
      pressKey(page.row("Triage"), { key: "Enter" });
      expect(page.whatChanged()).toBe("Triage");
      expect(page.inNewTab).toEqual([]);
    });

    it("opens nothing for a file no kind places", async () => {
      const page = await openPage();
      for (const [, init] of newTabKeys) pressKey(page.row("README.md"), init);
      expect(page.inNewTab).toEqual([]);
      expect(page.whatChanged()).toBeUndefined();
    });
  });

  describe("a version's row in History", () => {
    it("opens nothing on Ctrl Enter or Cmd Enter", async () => {
      const { root } = await openColumnsPage({ history: [sorterVersion] });
      const row = historyRow(root, sorterVersion.name);
      if (row === undefined) throw new Error("no row for the version");
      for (const [, init] of newTabKeys) pressKey(row, init);
      expect(pane(root)?.textContent ?? "").not.toContain(sorterVersion.name);
      // A plain Enter still opens it, so the row and the pane above are the right ones.
      pressKey(row, { key: "Enter" });
      await act(settle);
      expect(pane(root)?.textContent).toContain(sorterVersion.name);
    });
  });
});
