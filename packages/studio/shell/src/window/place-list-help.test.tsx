// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createAnnouncer } from "../announcer/announcer.ts";
import { defineFeature } from "../feature.ts";
import { createShell, type Shell } from "../shell.ts";
import { helpMenuEntries } from "../sidebar/help-menu.ts";
import { TabSet } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { installFakePopover } from "../test-support/fake-popover.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import type { WorkspaceContext } from "../workspace-context.ts";
import { StudioSidebar } from "./studio-sidebar.tsx";
import { StudioWindow } from "./studio-window.tsx";
import { StudioWorkspace } from "./studio-workspace.ts";

let restoreMedia: (() => void) | undefined;
let restoreModal: () => void;
let uninstallPopover: () => void;

beforeEach(() => {
  restoreModal = fakeShowModal();
  uninstallPopover = installFakePopover();
});

afterEach(() => {
  unmountAll();
  restoreModal();
  uninstallPopover();
  restoreMedia?.();
  restoreMedia = undefined;
});

/** A list as a feature draws it in the window's list column. */
function Rows() {
  return (
    <nav aria-label="Rows">
      <button type="button">A row</button>
    </nav>
  );
}

function Page() {
  return <section className="page" />;
}

const listColumn = { view: "Rows", load: async () => ({ Rows }) };
const page = { view: "Page", load: async () => ({ Page }) };
const codeKey = "code/workspace/files";

/**
 * Every kind of list the window's list column shows: Changes', which lists Pull requests below
 * it, the Inbox's, which lists nothing, an item kind's (Code), Home's view's, and the one a rail
 * entry's page brings (Messenger).
 */
const listsFeature = defineFeature({
  id: "lists",
  title: "Lists",
  register(studio) {
    studio.rail.add({
      id: "changes",
      label: "Changes",
      icon: "changes",
      order: 60,
      holds: ["changes", "pull-requests"],
      opens: "changes",
      shows: () => true,
    });
    studio.rail.add({
      id: "messenger",
      label: "Messenger",
      icon: "messenger",
      order: 30,
      holds: ["messenger"],
      opens: "messenger",
      shows: () => true,
      page: { ...page, listColumn },
    });
    studio.places.add({ id: "changes", ...page, listColumn });
    studio.places.add({ id: "pull-requests", ...page });
    studio.places.add({ id: "inbox", ...page, listColumn });
    studio.itemKinds.add({ kind: "code", label: "Code", icon: "code", open: page, listColumn });
    studio.home.setView({ listColumn, contentPane: page });
  },
});

/** A feature that adds one item to the Help menu, as first-run does; `picked` hears its run. */
function helpFeature(picked: string[]) {
  return defineFeature({
    id: "first-run",
    title: "First run",
    register(studio) {
      studio.help.add({
        id: "first-run.help",
        order: 20,
        title: "First run",
        items: () => [
          { id: "guide", label: "Show the guide again", run: () => picked.push("guide") },
        ],
      });
    },
  });
}

/** Lets the lazily imported views resolve and React draw them. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

interface Shown {
  readonly width?: number;
  /** Whether a feature added to the Help menu; yes by default. */
  readonly help?: boolean;
  readonly picked?: string[];
}

function shellWith({ help = true, picked = [] }: Shown): Shell {
  return createShell({
    features: help ? [listsFeature, helpFeature(picked)] : [listsFeature],
    timers: new FakeTimers(),
  });
}

/** Draws the Studio window with the page at `key` in its tab, and lets the views load. */
async function windowAt(key: string, shown: Shown = {}) {
  restoreMedia = new FakeMediaQueries(shown.width ?? 1280).install();
  const shell = shellWith(shown);
  const services = new MapTarget();
  shell.services.instantiate(services);
  const workspace = new StudioWorkspace({ toasts: shell.toasts, services });
  if (key !== "home") workspace.tabs.openHere({ key, title: key });
  const container = render(
    <StudioWindow
      shell={shell}
      workspace={workspace}
      host="desktop-app"
      platform="windows"
      language="en"
    />,
  );
  await settle();
  await settle();
  return container;
}

/** Every Help row the window shows: the Help menu's trigger, wherever it is. */
function helpRows(container: HTMLElement): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]')].filter(
    (button) => button.textContent === "Help",
  );
}

/**
 * The rows below the list at `key`, top to bottom: each row's name, and `-` for a divider. The
 * Help menu's own items, which the menu keeps beside its row, aren't rows.
 */
function rowsBelow(container: HTMLElement, key: string): string[] | undefined {
  const rows = container.querySelector(`[data-place-list="${key}"] > [data-place-sections]`);
  if (rows === null) return undefined;
  return [...rows.querySelectorAll("a, hr, nav > button")].map((row) =>
    row.tagName === "HR" ? "-" : (row.textContent ?? ""),
  );
}

verifies("shell.help-menu", () => {
  it("shows Help below a place's list and its section rows from 900px, under their divider", async () => {
    const container = await windowAt("changes");

    expect(rowsBelow(container, "changes")).toEqual(["Pull requests", "-", "Help"]);
    expect(helpRows(container)).toHaveLength(1);
    // The rows stay put below the list, which scrolls above them.
    expect(helpRows(container)[0]?.closest("[data-place-list-scroll]")).toBeNull();
  });

  it("shows Help right under the list's own line where the list lists no place", async () => {
    const container = await windowAt("inbox");

    expect(rowsBelow(container, "inbox")).toEqual(["Help"]);
    expect(helpRows(container)).toHaveLength(1);
  });

  it.each([
    ["an item kind's list", codeKey],
    ["the list of Home's view", "home"],
    ["the list a rail entry's page brings", "messenger"],
  ])("shows Help below %s", async (_list, key) => {
    const container = await windowAt(key);

    expect(rowsBelow(container, key)).toEqual(["Help"]);
    expect(helpRows(container)).toHaveLength(1);
  });

  it("opens the Help menu from the row below a list, and picking an item runs it", async () => {
    const picked: string[] = [];
    const container = await windowAt("changes", { picked });

    const help = helpRows(container)[0];
    const menu = document.getElementById(help?.getAttribute("popovertarget") ?? "");
    expect(menu?.textContent).toContain("First run");
    const guide = [...(menu?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])].find(
      (item) => item.textContent === "Show the guide again",
    );
    act(() => guide?.click());

    expect(picked).toEqual(["guide"]);
  });

  it("shows no Help row below a list when no group has items", async () => {
    const container = await windowAt("changes", { help: false });

    expect(rowsBelow(container, "changes")).toEqual(["Pull requests"]);
    expect(helpRows(container)).toEqual([]);
    unmountAll();
    expect(rowsBelow(await windowAt("inbox", { help: false }), "inbox")).toBeUndefined();
  });

  it("keeps Help in the Places list under 900px, where the column shows no list", async () => {
    const container = await windowAt("changes", { width: 800 });

    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(helpRows(container)).toHaveLength(1);
    expect(helpRows(container)[0]?.closest('nav[aria-label="Places"]')).not.toBeNull();
  });

  it("shows Help just above Settings below a list, where the column has a Settings row", async () => {
    restoreMedia = new FakeMediaQueries(1280).install();
    const shell = shellWith({});
    const announcer = createAnnouncer({ timers: new FakeTimers() });
    const context = {
      services: { get: () => undefined },
      announcer,
    } as unknown as WorkspaceContext;
    const tabs = new TabSet();
    tabs.openHere({ key: "changes", title: "Changes" });
    let opened = 0;
    const container = render(
      <StudioSidebar
        places={shell.contributions.places.list()}
        listOwners={new Map([["pull-requests", "changes"]])}
        placeLists
        tabs={tabs}
        announcer={announcer}
        platform="windows"
        contextFor={() => context}
        onSearch={() => {}}
        onSettings={() => {
          opened += 1;
        }}
        help={helpMenuEntries(shell.contributions.help.list(), () => context)}
      />,
    );
    await settle();

    expect(rowsBelow(container, "changes")).toEqual(["Pull requests", "-", "Help", "Settings"]);
    const settings = [...container.querySelectorAll("button")].find(
      (button) => button.textContent === "Settings",
    );
    act(() => settings?.click());
    expect(opened).toBe(1);
  });

  it("keeps the Settings row below a list that lists no place when no group has items", async () => {
    restoreMedia = new FakeMediaQueries(1280).install();
    const shell = shellWith({ help: false });
    const announcer = createAnnouncer({ timers: new FakeTimers() });
    const context = {
      services: { get: () => undefined },
      announcer,
    } as unknown as WorkspaceContext;
    const tabs = new TabSet();
    tabs.openHere({ key: "inbox", title: "Inbox" });
    const container = render(
      <StudioSidebar
        places={shell.contributions.places.list()}
        placeLists
        tabs={tabs}
        announcer={announcer}
        platform="windows"
        contextFor={() => context}
        onSearch={() => {}}
        onSettings={() => {}}
      />,
    );
    await settle();

    expect(rowsBelow(container, "inbox")).toEqual(["Settings"]);
  });
});
