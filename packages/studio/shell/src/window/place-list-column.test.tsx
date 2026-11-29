// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { defineFeature } from "../feature.ts";
import type { PlaceSlotProps } from "../points/frame.ts";
import { createShell, type Shell } from "../shell.ts";
import { TabSet } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import type { ItemViewProps } from "./item-view.tsx";
import { PlaceOpenItems } from "./place-open-items.ts";
import type { PlaceListPageProps } from "./studio-page.tsx";
import { StudioWindow } from "./studio-window.tsx";
import { StudioWorkspace } from "./studio-workspace.ts";

let media: FakeMediaQueries | undefined;
let restoreMedia: (() => void) | undefined;
let restoreModal: () => void;

beforeEach(() => {
  restoreModal = fakeShowModal();
});

afterEach(() => {
  unmountAll();
  restoreModal();
  restoreMedia?.();
  restoreMedia = undefined;
});

/** The Changes list as a feature draws it: one row per change, which opens it. */
function ChangesList({ open, setOpen }: PlaceSlotProps) {
  return (
    <nav aria-label="Changes list" data-open={open ?? ""}>
      {["instructions", "skill"].map((id) => (
        <button key={id} type="button" className={id} onClick={() => setOpen(id)}>
          {id}
        </button>
      ))}
    </nav>
  );
}

/** The Changes page: its own list only while the window doesn't draw it, then the open change. */
function ChangesPage(props: PlaceListPageProps) {
  return (
    <section className="changes-page" data-in-frame={String(props.listInFrame)}>
      {props.listInFrame ? null : <ChangesList {...props} />}
      <p className="opened">{props.open ?? "none"}</p>
    </section>
  );
}

const changesFeature = defineFeature({
  id: "changes",
  title: "Changes",
  register(studio) {
    studio.places.add({
      id: "changes",
      view: "ChangesPage",
      load: async () => ({ ChangesPage }),
      listColumn: { view: "ChangesList", load: async () => ({ ChangesList }) },
    });
  },
});

/** The Code page as an item kind's page draws it: its own tree only while the window doesn't. */
function CodePage(props: ItemViewProps) {
  return (
    <section className="code-page" data-in-frame={String(props.listInFrame)}>
      {props.listInFrame === true ? null : <CodeTree open={props.open} setOpen={props.setOpen} />}
      <p className="opened">{props.open ?? "none"}</p>
    </section>
  );
}

/** Code's tree, an item kind's list column: one row per file, which opens it. */
function CodeTree({ open, setOpen }: Pick<ItemViewProps, "open" | "setOpen">) {
  return (
    <nav aria-label="Code tree" data-open={open ?? ""}>
      <button type="button" className="readme" onClick={() => setOpen?.("README.md")}>
        README.md
      </button>
    </nav>
  );
}

const codeFeature = defineFeature({
  id: "code",
  title: "Code",
  register(studio) {
    studio.itemKinds.add({
      kind: "code",
      label: "Code",
      icon: "code",
      open: { view: "CodePage", load: async () => ({ CodePage }) },
      listColumn: { view: "CodeTree", load: async () => ({ CodeTree }) },
    });
  },
});

const codeKey = "code/workspace/files";

/** The Files view on the sidebar's switch, as the desktop app always has it. */
const filesFeature = defineFeature({
  id: "files",
  title: "Files",
  register(studio) {
    studio.sidebarViews.add({
      id: "files",
      order: 10,
      label: "Files",
      view: "FilesView",
      load: async () => ({ FilesView: () => <p className="file-tree">The file tree</p> }),
    });
  },
});

/**
 * Draws the window at `width` on Changes, or on the page at `key`, and lets the views load. With
 * `withFiles`, the sidebar has the Files view and so its Studio | Files switch.
 */
async function renderOnChanges(width: number, key = "changes", withFiles = false) {
  media = new FakeMediaQueries(width);
  restoreMedia = media.install();
  const shell: Shell = createShell({
    features: withFiles
      ? [changesFeature, codeFeature, filesFeature]
      : [changesFeature, codeFeature],
    timers: new FakeTimers(),
  });
  const services = new MapTarget();
  shell.services.instantiate(services);
  const workspace = new StudioWorkspace({ toasts: shell.toasts, services });
  workspace.tabs.openHere({ key, title: key === "changes" ? "Changes" : "Code" });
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
  return { container, tabs: workspace.tabs };
}

/** Lets the lazily imported views resolve and React draw them. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Picks the sidebar switch's tab named `name`, and lets its view load. */
async function pickSidebarTab(container: HTMLElement, name: string) {
  const tab = Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]')).find(
    (candidate) => candidate.textContent?.startsWith(name) === true,
  );
  await act(async () => tab?.click());
  await settle();
}

function listsIn(element: Element | null | undefined): number {
  return element?.querySelectorAll('nav[aria-label="Changes list"]').length ?? 0;
}

verifies("shell.rail-frame", () => {
  it("shows the place's own list in the window's list column, and none in the page, from 900px", async () => {
    const { container } = await renderOnChanges(1280);
    const column = container.querySelector('[data-place-list="changes"]');
    expect(column?.closest("main")).toBeNull();
    expect(listsIn(column)).toBe(1);
    expect(listsIn(container)).toBe(1);
    expect(container.querySelector('nav[aria-label="Places"]')).toBeNull();
    expect(container.querySelector(".changes-page")?.getAttribute("data-in-frame")).toBe("true");
  });

  it("keeps the Studio | Files switch above the place's own list, and shows Files when picked", async () => {
    const { container } = await renderOnChanges(1280, "changes", true);
    const tablist = container.querySelector('[role="tablist"][aria-label="Sidebar view"]');
    const column = container.querySelector('[data-place-list="changes"]');
    expect(tablist).not.toBeNull();
    expect(column?.closest('[role="tabpanel"]')).not.toBeNull();
    expect(listsIn(column)).toBe(1);
    expect(container.querySelector('nav[aria-label="Places"]')).toBeNull();

    await pickSidebarTab(container, "Files");
    expect(container.querySelector(".file-tree")?.textContent).toBe("The file tree");
    expect(container.querySelector("[data-place-list]")).toBeNull();
  });

  it("draws the place's list in its page while the switch shows Files, and in the column again on Studio", async () => {
    const { container } = await renderOnChanges(1280, "changes", true);
    await pickSidebarTab(container, "Files");
    expect(container.querySelector(".changes-page")?.getAttribute("data-in-frame")).toBe("false");
    expect(listsIn(container.querySelector("main"))).toBe(1);
    expect(listsIn(container)).toBe(1);

    await pickSidebarTab(container, "Studio");
    expect(container.querySelector(".changes-page")?.getAttribute("data-in-frame")).toBe("true");
    expect(listsIn(container.querySelector('[data-place-list="changes"]'))).toBe(1);
    expect(listsIn(container)).toBe(1);
  });

  it("keeps the Studio | Files switch above an item kind's own list, and shows Files when picked", async () => {
    const { container } = await renderOnChanges(1280, codeKey, true);
    const column = container.querySelector(`[data-place-list="${codeKey}"]`);
    expect(container.querySelector('[role="tablist"][aria-label="Sidebar view"]')).not.toBeNull();
    expect(column?.closest('[role="tabpanel"]')).not.toBeNull();
    expect(column?.querySelectorAll('nav[aria-label="Code tree"]')).toHaveLength(1);
    expect(container.querySelector('nav[aria-label="Places"]')).toBeNull();

    await pickSidebarTab(container, "Files");
    expect(container.querySelector(".file-tree")?.textContent).toBe("The file tree");
    expect(container.querySelector("[data-place-list]")).toBeNull();
  });

  it("draws an item kind's list in its page while the switch shows Files, and in the column again on Studio", async () => {
    const { container } = await renderOnChanges(1280, codeKey, true);
    await pickSidebarTab(container, "Files");
    expect(container.querySelector(".code-page")?.getAttribute("data-in-frame")).toBe("false");
    expect(container.querySelectorAll('main nav[aria-label="Code tree"]')).toHaveLength(1);
    expect(container.querySelectorAll('nav[aria-label="Code tree"]')).toHaveLength(1);

    await pickSidebarTab(container, "Studio");
    expect(container.querySelector(".code-page")?.getAttribute("data-in-frame")).toBe("true");
    const trees = container.querySelectorAll('nav[aria-label="Code tree"]');
    expect(trees).toHaveLength(1);
    expect(trees[0]?.closest(`[data-place-list="${codeKey}"]`)).not.toBeNull();
  });

  it("opens in the page the row picked in the window's list column", async () => {
    const { container } = await renderOnChanges(1280);
    const column = container.querySelector('[data-place-list="changes"]');
    await act(async () => column?.querySelector<HTMLElement>(".skill")?.click());
    expect(container.querySelector(".opened")?.textContent).toBe("skill");
  });

  it("keeps the places in the Places drawer under 900px, where the page draws its own list", async () => {
    const { container } = await renderOnChanges(800);
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector('nav[aria-label="Places"]')).not.toBeNull();
    expect(listsIn(container.querySelector("main"))).toBe(1);
    expect(container.querySelector(".changes-page")?.getAttribute("data-in-frame")).toBe("false");
  });

  it("keeps what's open when the window crosses 900px and back", async () => {
    const { container } = await renderOnChanges(1280);
    const column = container.querySelector('[data-place-list="changes"]');
    await act(async () => column?.querySelector<HTMLElement>(".skill")?.click());
    act(() => media?.resize(800));
    expect(container.querySelector(".opened")?.textContent).toBe("skill");
    expect(container.querySelector("main nav")?.getAttribute("data-open")).toBe("skill");
    act(() => media?.resize(1280));
    await settle();
    expect(container.querySelector(".opened")?.textContent).toBe("skill");
    const list = container.querySelector('[data-place-list="changes"] nav');
    expect(list?.getAttribute("data-open")).toBe("skill");
  });

  it("shows the places while the active tab is on a place without its own list", async () => {
    const { container, tabs } = await renderOnChanges(1280);
    act(() => tabs.openHere({ key: "home", title: "Home" }));
    await settle();
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector('nav[aria-label="Places"]')).not.toBeNull();
  });

  it("keeps an open item for each tab, and drops a tab's when it closes", () => {
    const tabs = new TabSet();
    tabs.openHere({ key: "changes", title: "Changes" });
    const first = tabs.active.id;
    const second = tabs.openInNewTab({ key: "changes/all", title: "All" }).tab.id;
    const open = new PlaceOpenItems(tabs);
    open.set(first, "changes", "skill");
    open.set(second, "changes", "instructions");
    expect(open.get(first, "changes")).toBe("skill");
    expect(open.get(second, "changes")).toBe("instructions");
    tabs.close(second);
    expect(open.get(second, "changes")).toBeUndefined();
    expect(open.get(first, "changes")).toBe("skill");
  });

  it("shows an item kind's own list in the window's list column, and none in its page, from 900px", async () => {
    const { container } = await renderOnChanges(1200, codeKey);
    const column = container.querySelector(`[data-place-list="${codeKey}"]`);
    expect(column?.closest("main")).toBeNull();
    expect(column?.querySelectorAll('nav[aria-label="Code tree"]').length).toBe(1);
    expect(container.querySelectorAll('nav[aria-label="Code tree"]').length).toBe(1);
    expect(container.querySelector('nav[aria-label="Places"]')).toBeNull();
    expect(container.querySelector(".code-page")?.getAttribute("data-in-frame")).toBe("true");
    await act(async () => column?.querySelector<HTMLElement>(".readme")?.click());
    expect(container.querySelector(".opened")?.textContent).toBe("README.md");
  });

  it("keeps the places under 900px on an item kind's page, which draws its own list", async () => {
    const { container } = await renderOnChanges(800, codeKey);
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector('nav[aria-label="Places"]')).not.toBeNull();
    expect(container.querySelectorAll('main nav[aria-label="Code tree"]').length).toBe(1);
    expect(container.querySelector(".code-page")?.getAttribute("data-in-frame")).toBe("false");
  });
});
