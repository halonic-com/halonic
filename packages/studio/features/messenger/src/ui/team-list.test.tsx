// @vitest-environment jsdom
import { FormatLocaleProvider, NarrowProvider } from "@halonicjs/studio-kit";
import { PagePreferences } from "@halonicjs/studio-services";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { StrictMode, useState } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Messenger } from "../messenger.ts";
import { button, openDialog, polyfillModals } from "../test-support/modal.ts";
import { byText, openMessenger, press, rowNames, settle, typeIn } from "../test-support/page.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import { MessengerList } from "./messenger-list.tsx";
import { MessengerPage } from "./messenger-page.tsx";

beforeEach(polyfillModals);
afterEach(() => {
  unmountAll();
  localStorage.clear();
});

/** Acme's chats with Chief, Kim and Mara, Kim at work, and Writer only in the Design channel. */
function acme() {
  let minute = 0;
  const messaging = new FakeAgentMessaging({
    now: () => new Date(Date.UTC(2026, 10, 29, 9, minute++)),
  });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const agents = ["Chief", "Kim", "Mara"].map((name) => {
    const agent = messaging.addAgent(source.id, {
      name,
      activity: name === "Kim" ? "working" : "idle",
    });
    const chat = messaging.addConversation(agent.id);
    messaging.addMessage(chat.id, { body: `${name} here.` });
    return agent;
  });
  const writer = messaging.addAgent(source.id, { name: "Writer", activity: "waiting" });
  const lead = agents[0]?.id ?? "";
  messaging.addConversation(lead, { title: "Design", members: [lead, writer.id] });
  return messaging;
}

/** The Studio window from 900px: Messenger's list in its list column, the page beside it. */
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

/** Messenger in a Studio window 1280px wide: the window's list column and the page. */
async function openInWindow(messaging: FakeAgentMessaging) {
  const rendered = render(
    <StrictMode>
      <FormatLocaleProvider locale="en-GB">
        <NarrowProvider narrow={false}>
          <WideWindow messenger={new Messenger(messaging)} />
        </NarrowProvider>
      </FormatLocaleProvider>
    </StrictMode>,
  );
  await settle();
  const column = rendered.querySelector<HTMLElement>("[data-window-column]");
  const page = rendered.querySelector<HTMLElement>("[data-window-page]");
  if (column === null || page === null) throw new Error("no window");
  return { column, page };
}

/** The Team below the chats, or null while none shows. */
function teamOf(list: HTMLElement): HTMLElement | null {
  return list.querySelector<HTMLElement>("nav [data-messenger-team]");
}

/** Each Team row's name and what it says under it, top to bottom. */
function members(list: HTMLElement): string[][] {
  return [...(teamOf(list)?.querySelectorAll("li") ?? [])].map((row) => [
    [...row.querySelectorAll("bdi")].at(-1)?.textContent ?? "",
    [...row.querySelectorAll("span.text-body")].at(-1)?.textContent ?? "",
  ]);
}

verifies("messenger.team-list", () => {
  it('shows "Team" below the chats in the window\'s list column, one row per agent, by name', async () => {
    const { column } = await openInWindow(acme());
    const team = teamOf(column);

    expect(team?.querySelector("h3")?.textContent).toBe("Team");
    expect(team?.querySelector("ul")?.getAttribute("aria-label")).toBe("Team");
    expect(members(column)).toEqual([
      ["Chief", "Idle"],
      ["Kim", "Working"],
      ["Mara", "Idle"],
      ["Writer", "Waiting"],
    ]);
    const chats = column.querySelector('nav ul[aria-label="Chats"]');
    expect(chats?.compareDocumentPosition(team as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // The Team's rows are no chats.
    expect(rowNames(column)).toEqual(["Design", "Mara", "Kim", "Chief"]);
  });

  it("opens an agent's chat in the page from its Team row", async () => {
    const { column, page } = await openInWindow(acme());
    await press(byText(teamOf(column) ?? column, "li button", "Kim"));

    expect(page.querySelector('[data-part="content-pane"] header')?.textContent).toContain("Kim");
    expect(page.querySelector("textarea")).not.toBeNull();
  });

  it("gives an agent without a chat a row with nothing to press", async () => {
    const { column } = await openInWindow(acme());
    const writer = byText(teamOf(column) ?? column, "li", "Writer");

    expect(writer?.querySelector("button")).toBeNull();
    expect(teamOf(column)?.querySelectorAll("li button")).toHaveLength(3);
  });

  it("shows no Team while a chat search is open", async () => {
    const { column } = await openInWindow(acme());
    await press(column.querySelector('nav button[aria-label^="Search chats"]'));
    await typeIn(column.querySelector('nav input[type="search"]'), "Kim");

    expect(column.querySelector('nav input[type="search"]')).not.toBeNull();
    expect(teamOf(column)).toBeNull();
  });

  it("shows no Team while the list holds no chat", async () => {
    const messaging = new FakeAgentMessaging({ now: () => new Date(Date.UTC(2026, 10, 29, 9)) });
    const source = messaging.addSource({ label: "Paperclip · Acme" });
    messaging.addAgent(source.id, { name: "Chief" });
    const { column } = await openInWindow(messaging);

    expect(column.textContent).toContain("No chats yet.");
    expect(teamOf(column)).toBeNull();
  });

  it("after Leave of the last chat, focuses the chat row before it, not a Team row", async () => {
    let minute = 0;
    const messaging = new FakeAgentMessaging({
      now: () => new Date(Date.UTC(2026, 10, 29, 9, minute++)),
    });
    const source = messaging.addSource({ label: "Paperclip · Acme" });
    const [chief, kim] = ["Chief", "Kim"].map((name) => messaging.addAgent(source.id, { name }));
    const members = [chief?.id ?? "", kim?.id ?? ""];
    const design = messaging.addConversation(members[0] ?? "", { title: "Design", members });
    messaging.addMessage(design.id, { body: "Mockups are up." });
    for (const id of members)
      messaging.addMessage(messaging.addConversation(id).id, { body: "Hi." });
    const { column, page } = await openInWindow(messaging);
    expect(rowNames(column)).toEqual(["Kim", "Chief", "Design"]);
    await press(byText(column, "nav li button", "Design"));
    await press(byText(page, "header button", "Leave channel"));
    await press(button("Leave", openDialog() ?? document));

    expect(rowNames(column)).toEqual(["Kim", "Chief"]);
    const chats = column.querySelector<HTMLElement>('nav ul[aria-label="Chats"]');
    expect(document.activeElement).toBe(byText(chats ?? column, "li > button", "Chief"));
  });

  it("names each agent's source while the list holds two, so two agents of one name differ", async () => {
    const messaging = new FakeAgentMessaging({ now: () => new Date(Date.UTC(2026, 10, 29, 9)) });
    for (const label of ["Acme", "Globex"]) {
      const source = messaging.addSource({ label });
      const kim = messaging.addAgent(source.id, { name: "Kim" });
      messaging.addMessage(messaging.addConversation(kim.id).id, { body: "Hi." });
    }
    const { column } = await openInWindow(messaging);
    const rows = [...(teamOf(column)?.querySelectorAll("li") ?? [])];

    const names = rows.map((row) => row.querySelector("bdi")?.parentElement?.textContent).sort();
    expect(names).toEqual(["Kim · Acme", "Kim · Globex"]);
  });

  it("names no source while the list holds one", async () => {
    const { column } = await openInWindow(acme());

    expect(teamOf(column)?.textContent).not.toContain("Paperclip · Acme");
  });

  it("leaves the Team out of the Messenger's own window, whose list holds the chats alone", async () => {
    const page = await openMessenger(acme());

    expect(rowNames(page)).toEqual(["Design", "Mara", "Kim", "Chief"]);
    expect(teamOf(page)).toBeNull();
  });
});
