// @vitest-environment jsdom

import { serviceKey } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { act, useEffect, useState } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { defineFeature } from "../feature.ts";
import type { HomeCardProps } from "../home/home-page.tsx";
import { homeViewWords } from "../home/home-view.tsx";
import type { HomeContentPaneProps, HomeListColumnProps } from "../points/home.ts";
import { createShell, type Shell } from "../shell.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { StudioWindow } from "./studio-window.tsx";
import { StudioWorkspace } from "./studio-workspace.ts";

let media: FakeMediaQueries | undefined;
let restoreMedia: (() => void) | undefined;
let restoreModal: () => void;

beforeEach(() => {
  restoreModal = fakeShowModal();
  chatRows = ["inbox", "triage", "drafts"];
});

afterEach(() => {
  unmountAll();
  restoreModal();
  restoreMedia?.();
  restoreMedia = undefined;
});

/** A service only the _chats_ feature's context reaches, so a slot shows whose context it got. */
const ChatsOwner = serviceKey<string>("chats.owner");

/** The chats the list column reads, and how a test takes one out while it's open. */
let chatRows: readonly string[] = [];
let removeChat: (id: string) => void = () => undefined;

/**
 * Home's list column as a feature draws it: "New chat" above the chats, which it reads before it
 * draws them, as Home's own column does. Its rows are built as the kit's `List` builds them.
 */
function ChatsColumn({ context, setOpen }: HomeListColumnProps) {
  const [rows, setRows] = useState<readonly string[] | undefined>(undefined);
  useEffect(() => {
    void Promise.resolve(chatRows).then(setRows);
  }, []);
  removeChat = (id) => setRows((current) => current?.filter((each) => each !== id));
  return (
    <nav aria-label="Chats">
      <p className="owner">{context.services.get(ChatsOwner)}</p>
      <button type="button" className="new-chat" onClick={() => setOpen("new")}>
        New chat
      </button>
      {/* biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the ARIA grid pattern on a table, as the kit's List */}
      <table role="grid">
        <tbody>
          {rows?.map((id) => (
            <tr key={id} data-row-id={id}>
              {/* biome-ignore lint/a11y/useKeyWithClickEvents: the kit's grid handles the keys */}
              <td
                // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a cell of the grid above
                role="gridcell"
                tabIndex={-1}
                className={id}
                onClick={() => setOpen(id)}
              >
                {id}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </nav>
  );
}

/** Home's content pane as a feature draws it: the open chat, else the sections. */
function ChatsPane({ context, open, sections }: HomeContentPaneProps) {
  const owner = context.services.get(ChatsOwner);
  return (
    <section className="chats-pane" data-owner={owner}>
      {open === undefined ? sections : `Chat ${open}`}
    </section>
  );
}

/** Needs you, with a button that opens a chat in Home's pane where Home gives it the way. */
function NeedsYouCard({ openChat }: HomeCardProps) {
  return (
    <>
      <p className="needs-you">Nothing waits</p>
      {openChat === undefined ? null : (
        <button type="button" className="ask" onClick={() => openChat("asked")}>
          Ask
        </button>
      )}
    </>
  );
}

/**
 * Messenger's rail entry, which has no page yet: a click selects it and the tab stays on Home. It
 * holds the Team place, which the list column then shows.
 */
const messengerFeature = defineFeature({
  id: "messenger",
  title: "Messenger",
  register(studio) {
    studio.places.add({
      id: "team",
      view: "TeamPage",
      load: async () => ({ TeamPage: () => <p className="team-page">Team</p> }),
    });
    studio.rail.add({
      id: "messenger",
      label: "Messenger",
      icon: "messenger",
      order: 30,
      holds: ["team"],
      opens: undefined,
      shows: () => true,
    });
  },
});

const chatsFeature = defineFeature({
  id: "chats",
  title: "Chats",
  provides: [ChatsOwner],
  register(studio) {
    studio.services.provide(ChatsOwner, () => "the chats feature");
    studio.home.setView({
      listColumn: { view: "ChatsColumn", load: async () => ({ ChatsColumn }) },
      contentPane: { view: "ChatsPane", load: async () => ({ ChatsPane }) },
    });
    studio.home.addCard({
      id: "needs-you",
      view: "NeedsYouCard",
      load: async () => ({ NeedsYouCard }),
    });
  },
});

/** Needs you alone, with no Home view set. */
const needsYouAloneFeature = defineFeature({
  id: "needs-you",
  title: "Needs you",
  register(studio) {
    studio.home.addCard({
      id: "needs-you",
      view: "NeedsYouCard",
      load: async () => ({ NeedsYouCard }),
    });
  },
});

/** A feature that gives the sidebar a Files view, as the app's Files feature does. */
const filesFeature = defineFeature({
  id: "acme-files",
  title: "Acme files",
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

/** Draws the window at `width` with `features`, and lets Home's views load. */
async function renderHome(features: Parameters<typeof createShell>[0]["features"], width = 1280) {
  media = new FakeMediaQueries(width);
  restoreMedia = media.install();
  const shell: Shell = createShell({ features, timers: new FakeTimers() });
  const services = new MapTarget();
  shell.services.instantiate(services);
  const workspace = new StudioWorkspace({ toasts: shell.toasts, services });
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

/** Lets the lazily imported views resolve and React draw them. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function buttonNamed(container: HTMLElement, name: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === name,
  );
}

function sidebarTab(container: HTMLElement, name: string): HTMLElement | undefined {
  return [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (each) => each.textContent?.startsWith(name) === true,
  );
}

function chatListsIn(element: Element | null | undefined): number {
  return element?.querySelectorAll('nav[aria-label="Chats"]').length ?? 0;
}

verifies("shell.home-view", () => {
  it("draws the list in the window's list column at 1280px, and the content pane alone in the page", async () => {
    const container = await renderHome([chatsFeature]);
    const column = container.querySelector('[data-place-list="home"]');
    expect(column?.closest("main")).toBeNull();
    expect(chatListsIn(column)).toBe(1);
    // One list column in the window: Home's list takes the places' room, and the page draws none.
    expect(chatListsIn(container)).toBe(1);
    expect(container.querySelector('nav[aria-label="Places"]')).toBeNull();
    const main = container.querySelector("main");
    expect(main?.querySelector("[data-sidebar-frame]")).toBeNull();
    const pane = main?.querySelector(".chats-pane");
    expect(pane?.querySelector("h1")?.textContent).toBe("Home");
    expect(pane?.querySelector(".needs-you")?.textContent).toBe("Nothing waits");
    expect(container.querySelectorAll("main")).toHaveLength(1);
  });

  it("keeps the open item when the window crosses 900px and back", async () => {
    const container = await renderHome([chatsFeature]);
    await act(async () => container.querySelector<HTMLElement>(".triage")?.click());
    act(() => media?.resize(800));
    await settle();
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector(".chats-pane")?.textContent).toBe("Chat triage");
    expect(buttonNamed(container, homeViewWords.back)).toBeDefined();
    act(() => media?.resize(1280));
    await settle();
    expect(chatListsIn(container.querySelector('[data-place-list="home"]'))).toBe(1);
    expect(container.querySelector("main .chats-pane")?.textContent).toBe("Chat triage");
    expect(buttonNamed(container, homeViewWords.back)).toBeUndefined();
  });

  it("keeps a picked rail entry's places in the list column while the tab stays on Home", async () => {
    const container = await renderHome([chatsFeature, messengerFeature]);
    const rail = container.querySelector<HTMLElement>("[data-icon-rail]");
    await act(async () => rail?.querySelector<HTMLElement>('[aria-label="Messenger"]')?.click());
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector('nav[aria-label="Places"]')).not.toBeNull();
    expect(container.querySelector("main .chats-pane")).not.toBeNull();
    // The column shows Messenger's places, so the page draws Home's list itself: never missing.
    await settle();
    expect(chatListsIn(container.querySelector("main"))).toBe(1);
    expect(chatListsIn(container)).toBe(1);
    await act(async () => rail?.querySelector<HTMLElement>('[aria-label="Home"]')?.click());
    await settle();
    expect(chatListsIn(container.querySelector('[data-place-list="home"]'))).toBe(1);
  });

  it("gives both slots the context of the feature that set them", async () => {
    const container = await renderHome([chatsFeature]);
    expect(container.querySelector(".owner")?.textContent).toBe("the chats feature");
    expect(container.querySelector(".chats-pane")?.getAttribute("data-owner")).toBe(
      "the chats feature",
    );
  });

  it("shows in the content pane what the list column opened", async () => {
    const container = await renderHome([chatsFeature]);
    await act(async () => container.querySelector<HTMLElement>(".triage")?.click());
    expect(container.querySelector(".chats-pane")?.textContent).toBe("Chat triage");
  });

  it("draws Home's sections alone while no feature set a view", async () => {
    const container = await renderHome([]);
    expect(container.querySelector("[data-sidebar-frame] .chats-pane")).toBeNull();
    expect(container.querySelector('nav[aria-label="Chats"]')).toBeNull();
    expect(container.querySelector("h1")?.textContent).toBe("Home");
  });

  it("shows one pane at a time under 900px: the list, then the open item under Back to Home", async () => {
    const container = await renderHome([chatsFeature], 800);
    expect(container.querySelector('nav[aria-label="Chats"]')).not.toBeNull();
    expect(container.querySelector(".chats-pane")).toBeNull();
    await act(async () => container.querySelector<HTMLElement>(".triage")?.click());
    expect(container.querySelector('nav[aria-label="Chats"]')?.parentElement?.className).toBe(
      "hidden",
    );
    expect(container.querySelector(".chats-pane")?.textContent).toBe("Chat triage");
    await act(async () => buttonNamed(container, homeViewWords.back)?.click());
    const column = container.querySelector('nav[aria-label="Chats"]')?.parentElement;
    expect(column?.className).toContain("flex");
    expect(container.querySelector(".chats-pane")).toBeNull();
  });

  it("moves the focus to Back to Home when an item opens under 900px, and back to its row after", async () => {
    const container = await renderHome([chatsFeature], 800);
    container.querySelector<HTMLElement>(".triage")?.focus();
    await act(async () => container.querySelector<HTMLElement>(".triage")?.click());
    expect(document.activeElement).toBe(buttonNamed(container, homeViewWords.back));
    await act(async () => buttonNamed(container, homeViewWords.back)?.click());
    expect(document.activeElement).toBe(container.querySelector(".triage"));
  });

  it("moves the focus to the first row on Back to Home when the open item's row is gone", async () => {
    const container = await renderHome([chatsFeature], 800);
    await act(async () => container.querySelector<HTMLElement>(".triage")?.click());
    await act(async () => removeChat("triage"));
    await act(async () => buttonNamed(container, homeViewWords.back)?.click());
    expect(document.activeElement).toBe(container.querySelector(".inbox"));
  });

  it("moves the focus to the column's first control on Back to Home while it shows no row", async () => {
    chatRows = [];
    const container = await renderHome([chatsFeature], 800);
    await act(async () => container.querySelector<HTMLElement>(".new-chat")?.click());
    expect(document.activeElement).toBe(buttonNamed(container, homeViewWords.back));
    await act(async () => buttonNamed(container, homeViewWords.back)?.click());
    expect(document.activeElement).toBe(container.querySelector(".new-chat"));
  });

  // jsdom lays nothing out, so the test checks the classes that make the column scroll; the
  // browser spec (`e2e/rail-frame.spec.ts`) scrolls a real one to its last chat.
  it("scrolls a list with more chats than fit inside the window's list column", async () => {
    chatRows = Array.from({ length: 80 }, (_, index) => `chat-${index}`);
    const container = await renderHome([chatsFeature, filesFeature]);
    const scroll = container.querySelector('[data-place-list="home"] [data-place-list-scroll]');
    expect(scroll?.querySelectorAll("[data-row-id]")).toHaveLength(80);
    expect([...(scroll?.classList ?? [])]).toEqual(
      expect.arrayContaining(["min-h-0", "flex-1", "overflow-y-auto"]),
    );
    // Only the list scrolls: the Studio | Files switch above it is outside it.
    expect(scroll?.querySelector('[role="tablist"]')).toBeNull();
  });

  it("keeps the Studio | Files switch above Home's list at 1280px", async () => {
    const container = await renderHome([chatsFeature, filesFeature]);
    const column = container.querySelector('[data-place-list="home"]');
    const tabList = container.querySelector('[role="tablist"][aria-label="Sidebar view"]');
    expect(chatListsIn(column)).toBe(1);
    expect(tabList).not.toBeNull();
    const following = Node.DOCUMENT_POSITION_FOLLOWING;
    expect((tabList?.compareDocumentPosition(column as Node) ?? 0) & following).toBe(following);
  });

  it("draws the list in the page, beside the content pane, while Files is picked, with the open item kept", async () => {
    const container = await renderHome([chatsFeature, filesFeature]);
    await act(async () => container.querySelector<HTMLElement>(".triage")?.click());
    await act(async () => sidebarTab(container, "Files")?.click());
    await settle();
    expect(container.querySelector(".file-tree")).not.toBeNull();
    expect(container.querySelector("[data-place-list]")).toBeNull();
    // The column shows Files, so Home's page draws its own list: one list, never none.
    const main = container.querySelector("main");
    expect(chatListsIn(main)).toBe(1);
    expect(chatListsIn(container)).toBe(1);
    expect(main?.querySelector(".chats-pane")?.textContent).toBe("Chat triage");
    expect(buttonNamed(container, homeViewWords.back)).toBeUndefined();
    await act(async () => main?.querySelector<HTMLElement>(".drafts")?.click());
    await act(async () => sidebarTab(container, "Studio")?.click());
    await settle();
    expect(chatListsIn(container.querySelector('[data-place-list="home"]'))).toBe(1);
    expect(chatListsIn(container.querySelector("main"))).toBe(0);
    expect(container.querySelector("main .chats-pane")?.textContent).toBe("Chat drafts");
  });

  it("shows Home's sections alone on a phone", async () => {
    const container = await renderHome([chatsFeature], 390);
    expect(container.querySelector('nav[aria-label="Chats"]')).toBeNull();
    expect(container.querySelector(".chats-pane")).toBeNull();
    expect(container.querySelector(".needs-you")?.textContent).toBe("Nothing waits");
  });
});

verifies("shell.home-open-chat", () => {
  it("lets a section open a chat in the content pane, as a row of the list does", async () => {
    const container = await renderHome([chatsFeature]);
    await act(async () => container.querySelector<HTMLElement>(".ask")?.click());
    expect(container.querySelector(".chats-pane")?.textContent).toBe("Chat asked");
  });

  it("gives a section no way to open a chat on a phone, where Home has no content pane", async () => {
    const container = await renderHome([chatsFeature], 390);
    expect(container.querySelector(".needs-you")?.textContent).toBe("Nothing waits");
    expect(container.querySelector(".ask")).toBeNull();
  });

  it("gives a section no way to open a chat while no feature set Home's view", async () => {
    const container = await renderHome([needsYouAloneFeature]);
    expect(container.querySelector(".needs-you")?.textContent).toBe("Nothing waits");
    expect(container.querySelector(".ask")).toBeNull();
  });
});
