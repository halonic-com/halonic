// @vitest-environment jsdom
import type { AgentMessaging } from "@halonicjs/ports";
import { FormatLocaleProvider, NarrowProvider } from "@halonicjs/studio-kit";
import { PagePreferences } from "@halonicjs/studio-services";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act, StrictMode, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Messenger } from "../messenger.ts";
import { button, openDialog, polyfillModals } from "../test-support/modal.ts";
import { byText, openChat, openMessenger, press, rowNames, settle } from "../test-support/page.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import { MessengerList } from "./messenger-list.tsx";
import { MessengerPage } from "./messenger-page.tsx";

beforeEach(polyfillModals);
afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
  localStorage.clear();
});

/** Acme's chats with Chief, Kim and Mara, then the Design channel with Chief and Kim, newest. */
function acme() {
  let minute = 0;
  const messaging = new FakeAgentMessaging({
    now: () => new Date(Date.UTC(2026, 10, 28, 9, minute++)),
  });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const agents = ["Chief", "Kim", "Mara"].map((name) => {
    const agent = messaging.addAgent(source.id, { name });
    const chat = messaging.addConversation(agent.id);
    messaging.addMessage(chat.id, { body: `${name} here.` });
    return agent;
  });
  const members = agents.slice(0, 2).map((agent) => agent.id);
  const design = messaging.addConversation(members[0] ?? "", { title: "Design", members });
  messaging.addMessage(design.id, { body: "Mockups are up." });
  return messaging;
}

/**
 * The two places the Studio window draws Messenger in from 900px: the list in its list column and
 * the page beside it. They have no parent of their own; all the window gives both is the tab's
 * open item.
 */
function WideWindow({ messenger }: { readonly messenger: Messenger }) {
  const [open, setOpen] = useState<string | undefined>(undefined);
  const slot = { open, setOpen };
  const preferences = new PagePreferences(localStorage, window);
  return (
    <>
      <aside data-window-column="">
        <MessengerList messenger={messenger} slot={slot} preferences={preferences} />
      </aside>
      <section data-window-page="">
        <MessengerPage messenger={messenger} preferences={preferences} slot={slot} listInFrame />
      </section>
    </>
  );
}

/** The window's list column and its page, with Messenger open in a window 1280px wide. */
interface Opened {
  readonly messenger: Messenger;
  readonly column: HTMLElement;
  readonly page: HTMLElement;
}

async function openInWindow(messaging: AgentMessaging): Promise<Opened> {
  const messenger = new Messenger(messaging);
  const rendered = render(
    <StrictMode>
      <FormatLocaleProvider locale="en-GB">
        <NarrowProvider narrow={false}>
          <WideWindow messenger={messenger} />
        </NarrowProvider>
      </FormatLocaleProvider>
    </StrictMode>,
  );
  await settle();
  const column = rendered.querySelector<HTMLElement>("[data-window-column]");
  const page = rendered.querySelector<HTMLElement>("[data-window-page]");
  if (column === null || page === null) throw new Error("no window");
  return { messenger, column, page };
}

/** The page's content pane. */
function paneOf(page: HTMLElement): HTMLElement {
  const pane = page.querySelector<HTMLElement>('[data-part="content-pane"]');
  if (pane === null) throw new Error("no content pane");
  return pane;
}

/** Picks an entry in the open chat's ··· menu, in the page. */
async function paneMenu(page: HTMLElement, name: string, entry: string): Promise<void> {
  await press(button(`More actions for ${name}`, paneOf(page).querySelector("header") ?? page));
  await press(byText(document.body, "[role=menuitem]", entry));
}

/** Opens the chat whose row in the window's column holds `name`. */
async function pick(column: HTMLElement, name: string): Promise<void> {
  await press(byText(column, "nav li button", name));
}

verifies("messenger.framed-list", () => {
  it("draws one list of chats, in the window's list column, and the page is the chat alone", async () => {
    const { column, page } = await openInWindow(acme());

    expect(column.querySelectorAll('nav[aria-label="Messenger"]')).toHaveLength(1);
    expect(rowNames(column)).toEqual(["Design", "Mara", "Kim", "Chief"]);
    expect(page.querySelector("nav")).toBeNull();
    expect(page.querySelector('[data-part="list-column"]')).toBeNull();
    expect(paneOf(page).textContent).toContain("Pick a chat");
  });

  it("fills the window's own panel: no frame and no second main landmark of its own", async () => {
    const { page } = await openInWindow(acme());

    expect(page.querySelector("main")).toBeNull();
    expect(paneOf(page).parentElement?.className).not.toContain("border");
    expect(paneOf(page).parentElement?.className).not.toContain("rounded");
  });

  it("opens the chat a row in the window's column picks, in the page", async () => {
    const { column, page } = await openInWindow(acme());
    await pick(column, "Mara");

    expect(paneOf(page).querySelector("header")?.textContent).toContain("Mara");
    expect(paneOf(page).querySelector("textarea")).not.toBeNull();
    expect(byText(column, "nav li", "Mara")?.querySelector("[aria-current]")).not.toBeNull();
  });

  it("opens Needs you from the window's column in the page, in the chat's place", async () => {
    const { column, page } = await openInWindow(acme());
    await pick(column, "Mara");
    await press(column.querySelector("[data-needs-you-entry]"));

    expect(paneOf(page).querySelector("textarea")).toBeNull();
    expect(paneOf(page).textContent).toContain("Needs you");
    expect(column.querySelector("[data-needs-you-entry]")?.getAttribute("aria-current")).toBe(
      "true",
    );
  });

  it("reads the chats once for the list and the page, as the page alone does", async () => {
    const alone = new FakeAgentMessaging();
    const aloneReads = vi.spyOn(alone, "listConversations");
    await openMessenger(alone);
    const messaging = new FakeAgentMessaging();
    const reads = vi.spyOn(messaging, "listConversations");
    await openInWindow(messaging);

    expect(aloneReads.mock.calls.length).toBeGreaterThan(0);
    expect(reads.mock.calls).toHaveLength(aloneReads.mock.calls.length);
  });

  it("shows a pin made in the page's menu in the window's column, and the page says it", async () => {
    const { column, page } = await openInWindow(acme());
    await pick(column, "Chief");
    await paneMenu(page, "Chief", "Pin chat");

    expect(rowNames(column)).toEqual(["Chief", "Design", "Mara", "Kim"]);
    expect(page.querySelector("[data-page-status]")?.textContent).toBe("Chat pinned.");
    // Said once, by the page: the list in the column has no line of its own for it.
    expect(column.textContent).not.toContain("Chat pinned.");
    await paneMenu(page, "Chief", "Unpin chat");
    expect(rowNames(column)).toEqual(["Design", "Mara", "Kim", "Chief"]);
  });

  it("after Leave, focuses the row that took the channel's place in the window's column", async () => {
    const { column, page } = await openInWindow(acme());
    await pick(column, "Design");
    await press(byText(paneOf(page), "header button", "Leave channel"));
    await press(button("Leave", openDialog() ?? document));

    expect(rowNames(column)).toEqual(["Mara", "Kim", "Chief"]);
    expect(page.querySelector("[data-page-status]")?.textContent).toBe("You left Design.");
    expect(document.activeElement).toBe(byText(column, "nav li > button", "Mara"));
    expect(paneOf(page).textContent).toContain("Pick a chat");
  });

  it("closes a chat marked unread and focuses its row in the window's column", async () => {
    const { column, page } = await openInWindow(acme());
    await pick(column, "Kim");
    await paneMenu(page, "Kim", "Mark as unread");

    expect(paneOf(page).querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(byText(column, "nav li > button", "Kim"));
  });

  it("opens a channel made from the column's New menu in the page, and lists it", async () => {
    const { column, page } = await openInWindow(acme());
    await press(button("New channel", column));
    const dialog = openDialog();
    const name = dialog?.querySelector<HTMLInputElement>("input:not([type=checkbox])");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(name, "Ops");
      name?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    for (const agent of ["Chief", "Kim"]) {
      const boxes = [...document.querySelectorAll<HTMLInputElement>("dialog input[type=checkbox]")];
      await press(boxes.find((each) => each.closest("label")?.textContent?.includes(agent)));
    }
    await press(button("Create channel", dialog ?? document));

    expect(rowNames(column)).toContain("Ops");
    expect(paneOf(page).querySelector("header")?.textContent).toContain("Ops");
  });

  it("leaves the list out of the window's column with nothing connected", async () => {
    const { column, page } = await openInWindow(new FakeAgentMessaging());

    expect(column.querySelector("nav")).toBeNull();
    expect(column.textContent).toBe("");
    expect(paneOf(page).textContent).toContain("No connections");
  });

  it("keeps the list in the page's own window, where no window draws it", async () => {
    const page = await openMessenger(acme());

    expect(page.querySelector('nav[data-part="list-column"]')).not.toBeNull();
    expect(page.querySelector('main[data-part="content-pane"]')).not.toBeNull();
    await openChat(page, "Mara");
    expect(page.querySelector("main header")?.textContent).toContain("Mara");
  });
});
