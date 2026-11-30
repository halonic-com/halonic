// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineFeature } from "../feature.ts";
import type { PlaceSlotProps } from "../points/frame.ts";
import { listOwnersOf } from "../rail/window-rail.tsx";
import { createShell } from "../shell.ts";
import { currentLocation, tabHistory } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import type { PlaceListPageProps } from "./studio-page.tsx";
import { StudioWindow } from "./studio-window.tsx";
import { StudioWorkspace } from "./studio-workspace.ts";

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
      <button type="button" className="skill" onClick={() => setOpen("skill")}>
        skill
      </button>
    </nav>
  );
}

/** The Changes page: the open change, and its own list only while the window doesn't draw it. */
function ChangesPage(props: PlaceListPageProps) {
  return (
    <section className="changes-page">
      {props.listInFrame ? null : <ChangesList {...props} />}
      <p className="opened">{props.open ?? "none"}</p>
    </section>
  );
}

function PullRequestsPage() {
  return <h1 className="pull-requests-page">Pull requests</h1>;
}

/** Changes and Pull requests, in one feature here; in the Studio, Team adds Pull requests. */
const changesFeature = defineFeature({
  id: "changes",
  title: "Changes",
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
    studio.places.add({
      id: "changes",
      view: "ChangesPage",
      load: async () => ({ ChangesPage }),
      listColumn: { view: "ChangesList", load: async () => ({ ChangesList }) },
    });
    studio.places.add({
      id: "pull-requests",
      view: "PullRequestsPage",
      load: async () => ({ PullRequestsPage }),
      signal: () => ({ mark: "problems", value: 2, spoken: "2 problems" }),
    });
  },
});

function MessengerPage({ open }: PlaceListPageProps) {
  return (
    <section className="messenger-page">
      <h1>Messenger</h1>
      <p className="opened-chat">{open ?? "none"}</p>
    </section>
  );
}

function MessengerList({ open, setOpen }: PlaceSlotProps) {
  return (
    <nav aria-label="Messenger list" data-open={open ?? ""}>
      <button type="button" className="ada" onClick={() => setOpen("ada")}>
        Ada
      </button>
    </nav>
  );
}

function SpendPage() {
  return <h1 className="spend-page">Spend and seats</h1>;
}

/** Messenger's entry brings its own page and list, and holds Spend and seats. */
const messengerFeature = defineFeature({
  id: "messenger",
  title: "Messenger",
  register(studio) {
    studio.rail.add({
      id: "messenger",
      label: "Messenger",
      icon: "messenger",
      order: 30,
      holds: ["messenger", "team"],
      opens: "messenger",
      shows: () => true,
      page: {
        view: "MessengerPage",
        load: async () => ({ MessengerPage }),
        listColumn: { view: "MessengerList", load: async () => ({ MessengerList }) },
      },
    });
    studio.places.add({ id: "team", view: "SpendPage", load: async () => ({ SpendPage }) });
  },
});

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
 * Draws the window at `width` on `key`, and lets the views load. With `withFiles`, the sidebar has
 * the Files view and so its Studio | Files switch.
 */
async function renderOn(key: string, title: string, width: number, withFiles = false) {
  restoreMedia = new FakeMediaQueries(width).install();
  const features = [changesFeature, messengerFeature];
  const shell = createShell({
    features: withFiles ? [...features, filesFeature] : features,
    timers: new FakeTimers(),
  });
  const services = new MapTarget();
  shell.services.instantiate(services);
  const workspace = new StudioWorkspace({ toasts: shell.toasts, services });
  workspace.tabs.openHere({ key, title });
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
  return { container, tabs: workspace.tabs, announcer: shell.announcer };
}

/** Lets the lazily imported views resolve and React draw them. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function sectionRow(container: Element): HTMLElement | null {
  return container.querySelector<HTMLElement>('[data-place-sections] a[href*="pull-requests"]');
}

/** The Spend and seats row below Messenger's list. */
function spendRow(container: Element): HTMLElement | null {
  return container.querySelector<HTMLElement>('[data-place-sections] a[href*="team"]');
}

/** Every link to Pull requests anywhere in the window. */
function pullRequestLinks(container: Element): number {
  return container.querySelectorAll('a[href*="pull-requests"]').length;
}

/** Picks the `skill` change in the list column and lets the page follow. */
async function pickSkill(container: Element) {
  const list = container.querySelector('[data-place-list="changes"] nav');
  await act(async () => list?.querySelector<HTMLElement>(".skill")?.click());
  await settle();
}

/** Picks the sidebar switch's tab named `name`, and lets its view load. */
async function pickSidebarTab(container: Element, name: string) {
  const tab = Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]')).find(
    (candidate) => candidate.textContent?.startsWith(name) === true,
  );
  await act(async () => tab?.click());
  await settle();
}

function openInList(container: Element): string | null | undefined {
  return container.querySelector('[data-place-list="changes"] nav')?.getAttribute("data-open");
}

verifies("shell.list-column-sections", () => {
  it("lists the places an entry holds below the list of the page it opens, with icon, signal and no group heading", async () => {
    const { container } = await renderOn("changes", "Changes", 1280);
    const column = container.querySelector('[data-place-list="changes"]');
    expect(column?.querySelector('nav[aria-label="Changes list"]')).not.toBeNull();
    const sections = column?.querySelector("[data-place-sections]");
    expect(sections?.textContent).toContain("Pull requests");
    expect(sections?.textContent).toContain("2");
    expect(sections?.querySelector("svg")).not.toBeNull();
    expect(sections?.querySelector("h2")).toBeNull();
  });

  it("lists Pull requests once in the window, in the section, on Changes and on Pull requests", async () => {
    const { container } = await renderOn("changes", "Changes", 1280);
    expect(pullRequestLinks(container)).toBe(1);
    await act(async () => sectionRow(container)?.click());
    await settle();
    expect(pullRequestLinks(container)).toBe(1);
    expect(sectionRow(container)).not.toBeNull();
  });

  it("keeps the list of the page the entry opens while the tab shows a place it lists, marking that place", async () => {
    const { container, tabs } = await renderOn("changes", "Changes", 1280);
    const row = sectionRow(container);
    expect(row).not.toBeNull();
    await act(async () => row?.click());
    await settle();
    expect(currentLocation(tabs.active).key).toBe("pull-requests");
    expect(container.querySelector(".pull-requests-page")).not.toBeNull();
    expect(container.querySelector('[data-place-list="changes"]')).not.toBeNull();
    expect(sectionRow(container)?.getAttribute("aria-current")).toBe("page");
  });

  it("shows the Files view in place of the entry page's list while Files is picked on a listed place", async () => {
    const { container } = await renderOn("pull-requests", "Pull requests", 1280, true);
    expect(container.querySelector('[data-place-list="changes"]')).not.toBeNull();

    await pickSidebarTab(container, "Files");
    expect(container.querySelector(".file-tree")?.textContent).toBe("The file tree");
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector('nav[aria-label="Changes list"]')).toBeNull();
    expect(container.querySelector(".pull-requests-page")).not.toBeNull();

    await pickSidebarTab(container, "Studio");
    expect(container.querySelector('[data-place-list="changes"]')).not.toBeNull();
    expect(sectionRow(container)?.getAttribute("aria-current")).toBe("page");
  });

  it("marks no item open while the tab shows a listed place, and opens the page with an item picked there", async () => {
    const { container, tabs } = await renderOn("changes", "Changes", 1280);
    await pickSkill(container);
    expect(openInList(container)).toBe("skill");
    await act(async () => sectionRow(container)?.click());
    await settle();
    expect(openInList(container)).toBe("");
    await pickSkill(container);
    expect(currentLocation(tabs.active).key).toBe("changes");
    expect(container.querySelector(".opened")?.textContent).toBe("skill");
    expect(openInList(container)).toBe("skill");
  });

  it("opens a section row's place in a new tab on a Ctrl-click, and says so", async () => {
    const { container, tabs, announcer } = await renderOn("changes", "Changes", 1280);
    const announce = vi.spyOn(announcer, "announce");
    act(() => {
      sectionRow(container)?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
      );
    });
    expect(tabs.state.tabs.map((tab) => tabHistory(tab).at(-1)?.key)).toEqual([
      "changes",
      "pull-requests",
    ]);
    expect(currentLocation(tabs.active).key).toBe("changes");
    expect(announce.mock.calls.map(([text]) => text)).toContain(
      "Opened Pull requests in a new tab.",
    );
  });

  it("keeps the places in the Places drawer under 900px", async () => {
    const { container } = await renderOn("pull-requests", "Pull requests", 800);
    const opener = container.querySelector<HTMLElement>('button[aria-label="Places"]');
    expect(opener).not.toBeNull();
    await act(async () => opener?.click());
    expect(opener?.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector("[data-place-list]")).toBeNull();
    const drawer = container.querySelector('nav[aria-label="Places"]');
    expect(drawer?.querySelector('a[href*="pull-requests"]')).not.toBeNull();
  });

  it("lists the places a rail entry holds below the list of the page the entry brings", async () => {
    const { container } = await renderOn("messenger", "Messenger", 1280);
    const column = container.querySelector('[data-place-list="messenger"]');
    expect(column?.querySelector('nav[aria-label="Messenger list"]')).not.toBeNull();
    expect(spendRow(container)?.textContent).toContain("Spend and seats");
    expect(container.querySelectorAll('a[href*="team"]')).toHaveLength(1);
  });

  it("keeps an entry page's list while the tab shows a place the entry holds, marking that place", async () => {
    const { container, tabs } = await renderOn("messenger", "Messenger", 1280);
    await act(async () => spendRow(container)?.click());
    await settle();
    expect(currentLocation(tabs.active).key).toBe("team");
    expect(container.querySelector(".spend-page")).not.toBeNull();
    expect(container.querySelector('[data-place-list="messenger"] nav')).not.toBeNull();
    expect(spendRow(container)?.getAttribute("aria-current")).toBe("page");
    expect(container.querySelectorAll('a[href*="team"]')).toHaveLength(1);
  });

  it("keeps an entry page's list on a held place while Files is picked on the switch", async () => {
    const { container, tabs } = await renderOn("changes", "Changes", 1280, true);
    await pickSidebarTab(container, "Files");
    expect(container.querySelector(".file-tree")).not.toBeNull();

    act(() => tabs.openHere({ key: "team", title: "Spend and seats" }));
    await settle();
    await settle();
    expect(container.querySelector(".spend-page")).not.toBeNull();
    expect(container.querySelectorAll('nav[aria-label="Messenger list"]')).toHaveLength(1);
    expect(container.querySelector('[data-place-list="messenger"] nav')).not.toBeNull();
    expect(spendRow(container)?.getAttribute("aria-current")).toBe("page");
    expect(container.querySelector(".file-tree")).toBeNull();
  });

  it("opens the entry's page, by the entry's name, with the item picked in its list on a held place", async () => {
    const { container, tabs } = await renderOn("team", "Spend and seats", 1280);
    const list = container.querySelector('[data-place-list="messenger"] nav');
    expect(list?.getAttribute("data-open")).toBe("");
    await act(async () => list?.querySelector<HTMLElement>(".ada")?.click());
    await settle();
    expect(currentLocation(tabs.active)).toEqual({ key: "messenger", title: "Messenger" });
    expect(container.querySelector(".opened-chat")?.textContent).toBe("ada");
    expect(spendRow(container)?.getAttribute("aria-current")).toBeNull();
  });

  it("maps each place an entry holds besides the page it opens to that page, and no item kinds", () => {
    const entry = { id: "changes", label: "Changes", icon: "changes", order: 60 } as const;
    const owners = listOwnersOf([
      { ...entry, holds: ["changes", "pull-requests"], opens: "changes", shows: () => true },
      { ...entry, id: "messenger", holds: ["team"], opens: undefined, shows: () => true },
      { ...entry, id: "code", holds: ["code", "file"], opens: "code", shows: () => true },
    ]);
    expect([...owners]).toEqual([["pull-requests", "changes"]]);
  });
});
