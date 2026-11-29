// @vitest-environment jsdom

import { serviceKey } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { defineFeature } from "../feature.ts";
import { phonePlaceTops } from "../phone/place-stacks.ts";
import type { PlaceSlotProps } from "../points/frame.ts";
import { createShell } from "../shell.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { PHONE_WIDTH, renderPhoneWindow, settle } from "../test-support/phone-window.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import type { ViewRef } from "../view.ts";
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
  window.history.replaceState(null, "");
});

/** Only the feature that provides it may read it, so the page's context is that feature's. */
const ChatsOwner = serviceKey<string>("chat.owner");

/** The chats as a feature draws them: one row per chat, which opens it. */
function ChatsList({ open, setOpen }: PlaceSlotProps) {
  return (
    <nav aria-label="Chats" data-open={open ?? ""}>
      {["sorter", "writer"].map((id) => (
        <button key={id} type="button" className={id} onClick={() => setOpen(id)}>
          {id}
        </button>
      ))}
    </nav>
  );
}

/** Messenger's page: its own list only while the window doesn't draw it, then the open chat. */
function ChatsPage(props: PlaceListPageProps) {
  return (
    <section className="chats-page" data-in-frame={String(props.listInFrame)}>
      <h1 tabIndex={-1}>{`Chats of ${props.context.services.get(ChatsOwner)}`}</h1>
      {props.listInFrame ? null : <ChatsList {...props} />}
      <p className="opened">{props.open ?? "none"}</p>
    </section>
  );
}

const chatsList: ViewRef = { view: "ChatsList", load: async () => ({ ChatsList }) };

/** A feature whose Messenger entry brings its page, with or without its own list column. */
function chatFeature(listColumn: ViewRef | undefined) {
  return defineFeature({
    id: "chat",
    title: "Chat",
    provides: [ChatsOwner],
    register(studio) {
      studio.services.provide(ChatsOwner, () => "chat");
      studio.rail.add({
        id: "messenger",
        label: "Messenger",
        icon: "messenger",
        order: 30,
        holds: ["messenger"],
        opens: phonePlaceTops.messenger.key,
        shows: () => true,
        page: {
          view: "ChatsPage",
          load: async () => ({ ChatsPage }),
          ...(listColumn === undefined ? {} : { listColumn }),
        },
      });
    },
  });
}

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
 * Draws the desktop window at `width`, and opens Messenger from the rail. With `filesFirst`, the
 * sidebar has the Files view, and the person picks it on Home before opening Messenger.
 */
async function renderOnMessenger(
  width: number,
  listColumn: ViewRef | undefined,
  filesFirst = false,
) {
  media = new FakeMediaQueries(width);
  restoreMedia = media.install();
  const features = filesFirst ? [chatFeature(listColumn), filesFeature] : [chatFeature(listColumn)];
  const shell = createShell({ features, timers: new FakeTimers() });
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
  if (filesFirst) {
    await settle();
    const files = Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]')).find(
      (tab) => tab.textContent?.startsWith("Files") === true,
    );
    await act(async () => files?.click());
    await settle();
  }
  const entry = container.querySelector<HTMLElement>(
    'nav[aria-label="Apps"] [aria-label="Messenger"]',
  );
  act(() => entry?.click());
  await settle();
  await settle();
  return { container, entry };
}

function listsIn(element: Element | null | undefined): number {
  return element?.querySelectorAll('nav[aria-label="Chats"]').length ?? 0;
}

verifies("shell.rail-entry-page", () => {
  it("draws the entry's page, with its feature's context, when the rail opens the entry", async () => {
    const { container, entry } = await renderOnMessenger(1280, chatsList);
    expect(container.querySelector("main .chats-page h1")?.textContent).toBe("Chats of chat");
    expect(entry?.getAttribute("aria-current")).toBe("page");
  });

  it("shows the page's own list in the window's list column, and none in the page, from 900px", async () => {
    const { container } = await renderOnMessenger(1280, chatsList);
    const column = container.querySelector('[data-place-list="messenger"]');
    expect(column?.closest("main")).toBeNull();
    expect(listsIn(column)).toBe(1);
    expect(listsIn(container)).toBe(1);
    expect(container.querySelector('nav[aria-label="Places"]')).toBeNull();
    expect(container.querySelector(".chats-page")?.getAttribute("data-in-frame")).toBe("true");
  });

  it("keeps the page's list in the window's list column, once, while Files is picked", async () => {
    const { container } = await renderOnMessenger(1280, chatsList, true);
    expect(container.querySelector(".file-tree")).toBeNull();
    expect(listsIn(container.querySelector('[data-place-list="messenger"]'))).toBe(1);
    expect(listsIn(container)).toBe(1);
    expect(container.querySelector(".chats-page")?.getAttribute("data-in-frame")).toBe("true");
  });

  it("opens in the page the row picked in the window's list column", async () => {
    const { container } = await renderOnMessenger(1280, chatsList);
    const column = container.querySelector('[data-place-list="messenger"]');
    await act(async () => column?.querySelector<HTMLElement>(".writer")?.click());
    expect(container.querySelector(".opened")?.textContent).toBe("writer");
  });

  it("keeps the places in the Places drawer under 900px, where the page draws its own list", async () => {
    const { container } = await renderOnMessenger(800, chatsList);
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector('nav[aria-label="Places"]')).not.toBeNull();
    expect(listsIn(container.querySelector("main"))).toBe(1);
    expect(container.querySelector(".chats-page")?.getAttribute("data-in-frame")).toBe("false");
  });

  it("keeps what's open when the window crosses 900px and back", async () => {
    const { container } = await renderOnMessenger(1280, chatsList);
    const column = container.querySelector('[data-place-list="messenger"]');
    await act(async () => column?.querySelector<HTMLElement>(".writer")?.click());
    act(() => media?.resize(800));
    expect(container.querySelector("main nav")?.getAttribute("data-open")).toBe("writer");
    act(() => media?.resize(1280));
    await settle();
    const list = container.querySelector('[data-place-list="messenger"] nav');
    expect(list?.getAttribute("data-open")).toBe("writer");
  });

  it("shows the places beside a page that brings no list of its own", async () => {
    const { container } = await renderOnMessenger(1280, undefined);
    expect(container.querySelector("[data-place-list]")).toBeNull();
    expect(container.querySelector('nav[aria-label="Places"]')).not.toBeNull();
    expect(container.querySelector(".chats-page")?.getAttribute("data-in-frame")).toBe("false");
  });

  it("draws the page with its own list on a phone, from the bottom navigation's Messenger", async () => {
    restoreMedia = new FakeMediaQueries(PHONE_WIDTH).install();
    const phone = renderPhoneWindow([chatFeature(chatsList)]);
    phone.tapPlace("Messenger");
    await settle();
    expect(phone.heading()).toBe("Chats of chat");
    expect(listsIn(phone.container.querySelector("main"))).toBe(1);
    expect(phone.container.querySelector(".chats-page")?.getAttribute("data-in-frame")).toBe(
      "false",
    );
  });
});
