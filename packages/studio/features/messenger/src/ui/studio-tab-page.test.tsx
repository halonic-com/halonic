// @vitest-environment jsdom
import type { MessagingId } from "@halonicjs/ports";
import { FormatLocaleProvider, NarrowProvider } from "@halonicjs/studio-kit";
import { type ChatOpens, PagePreferences } from "@halonicjs/studio-services";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act, StrictMode, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ChatOpensService, MessengerService } from "../api.ts";
import { Messenger } from "../messenger.ts";
import { byText, press, rowNames, settle } from "../test-support/page.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import { MessengerList } from "./messenger-list.tsx";
import { MessengerPage, MessengerTabPage } from "./messenger-page.tsx";

interface FakePicture {
  readonly width: number;
  readonly height: number;
  closed: boolean;
  close(): void;
}

const drawn: FakePicture[] = [];

/**
 * The picture decoder and canvas jsdom lacks. A closed picture refuses to be drawn, as a browser's
 * does.
 */
beforeEach(() => {
  vi.stubGlobal("createImageBitmap", () => {
    const picture: FakePicture = {
      width: 2,
      height: 2,
      closed: false,
      close: () => {
        picture.closed = true;
      },
    };
    return Promise.resolve(picture);
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: (picture: FakePicture) => {
      if (picture.closed) throw new Error("The picture was closed before it was drawn.");
      drawn.push(picture);
    },
  } as unknown as CanvasRenderingContext2D);
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  drawn.length = 0;
});

/** Acme's chats with Chief and with Mara, who has a picture; Mara's is the newest. */
function acme() {
  let minute = 0;
  const messaging = new FakeAgentMessaging({
    now: () => new Date(Date.UTC(2026, 10, 28, 9, minute++)),
  });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const picture = { name: "mara.png", type: "image/png", bytes: new Uint8Array([137, 80, 78, 71]) };
  const chief = messaging.addAgent(source.id, { name: "Chief" });
  const mara = messaging.addAgent(source.id, { name: "Mara", picture });
  const chiefChat = messaging.addConversation(chief.id);
  messaging.addMessage(chiefChat.id, { body: "Chief here." });
  const maraChat = messaging.addConversation(mara.id);
  messaging.addMessage(maraChat.id, { body: "Mara here." });
  return { messaging, source, mara, maraChat };
}

/** What a test changes in {@link TwoTabs}: which of the two tabs' pages and the list are drawn. */
interface Shown {
  readonly first: boolean;
  readonly second: boolean;
  readonly list: boolean;
}

/** The first tab on Messenger's page, with the window's list column beside it. */
const pageAndList: Shown = { first: true, second: false, list: true };

let show: (shown: Shown) => void = () => {};

/**
 * Messenger in two tabs of one Studio window 1280px wide: each tab's page stays mounted while its
 * tab shows Messenger, and the window's one list column draws the list for the active tab. On a
 * place Messenger's entry holds, the tab's page is gone and the list stays.
 */
function TwoTabs({ messenger, start }: { readonly messenger: Messenger; readonly start: Shown }) {
  const [shown, setShown] = useState<Shown>(start);
  const [open, setOpen] = useState<string | undefined>(undefined);
  show = setShown;
  const slot = { open, setOpen };
  const preferences = new PagePreferences(localStorage, window);
  const page = (
    <MessengerPage messenger={messenger} preferences={preferences} slot={slot} listInFrame />
  );
  return (
    <>
      <aside data-window-column="">
        {shown.list ? (
          <MessengerList messenger={messenger} slot={slot} preferences={preferences} />
        ) : null}
      </aside>
      {shown.first ? <section data-tab="first">{page}</section> : null}
      {shown.second ? <section data-tab="second">{page}</section> : null}
    </>
  );
}

/** The avatar of the row that holds `name`, in the window's list column. */
function rowAvatar(container: HTMLElement, name: string): Element | null | undefined {
  return byText(container, "[data-window-column] nav li button", name)?.firstElementChild;
}

/** What the Needs you entry in the window's list column says, its count included. */
function needsYouEntry(container: HTMLElement): string | null | undefined {
  return container.querySelector("[data-window-column] [data-needs-you-entry]")?.textContent;
}

/** {@link TwoTabs} for `messenger`, as a Studio window 1280px wide draws it. */
function wideWindow(messenger: Messenger, start: Shown = pageAndList): HTMLElement {
  return render(
    <FormatLocaleProvider locale="en-GB">
      <NarrowProvider narrow={false}>
        <TwoTabs messenger={messenger} start={start} />
      </NarrowProvider>
    </FormatLocaleProvider>,
  );
}

/** Hand-overs as the shell gives them, counting what the page asks of them. */
function handOvers(waiting: MessagingId) {
  const asked = { takes: 0, listens: 0 };
  const opens: ChatOpens = {
    takePending: async () => {
      asked.takes += 1;
      return waiting;
    },
    subscribe() {
      asked.listens += 1;
      return () => {};
    },
  };
  return { opens, asked };
}

verifies("messenger.framed-list", () => {
  it("never draws a picture a page that has gone read, with Messenger in two tabs", async () => {
    const messenger = new Messenger(acme().messaging);
    const container = wideWindow(messenger);
    await settle();
    // The second tab opens Messenger: a second page, on the same pictures.
    act(() => show({ first: true, second: true, list: true }));
    await settle();
    expect(rowAvatar(container, "Mara")?.querySelector("canvas")).not.toBeNull();

    // In the second tab the person goes to Library: its page goes, and so does the list.
    act(() => show({ first: true, second: false, list: false }));
    await settle();
    const before = drawn.length;
    // Back on the first tab, whose page stayed: the column draws the list again.
    act(() => show(pageAndList));
    await settle();

    expect(rowAvatar(container, "Mara")?.querySelector("canvas")).not.toBeNull();
    expect(drawn.length).toBeGreaterThan(before);
    expect(drawn.slice(before).every((picture) => !picture.closed)).toBe(true);
  });

  it("reads the chats itself while no Messenger page is drawn, as on a place its entry holds", async () => {
    const { messaging } = acme();
    const rows = vi.spyOn(messaging, "listConversations");
    const messenger = new Messenger(messaging);
    function ListAlone() {
      const [open, setOpen] = useState<string | undefined>(undefined);
      return <MessengerList messenger={messenger} slot={{ open, setOpen }} />;
    }
    const column = render(
      <FormatLocaleProvider locale="en-GB">
        <NarrowProvider narrow={false}>
          <ListAlone />
        </NarrowProvider>
      </FormatLocaleProvider>,
    );
    await settle();

    expect(rowNames(column)).toEqual(["Mara", "Chief"]);
    expect(rows).toHaveBeenCalledTimes(1);
    expect(byText(column, "nav li button", "Mara")?.querySelector("canvas")).not.toBeNull();
  });

  it("starts reading the chats when its page goes, on the way to a place its entry holds", async () => {
    const { messaging } = acme();
    const rows = vi.spyOn(messaging, "listConversations");
    const container = wideWindow(new Messenger(messaging));
    await settle();
    expect(rows).toHaveBeenCalledTimes(1);
    const before = drawn.length;

    // Overview's row, below the chats: the page goes; the list stays, and so do its pictures.
    act(() => show({ first: false, second: false, list: true }));
    await settle();

    expect(rows).toHaveBeenCalledTimes(2);
    expect(rowNames(container)).toEqual(["Mara", "Chief"]);
    expect(rowAvatar(container, "Mara")?.querySelector("canvas")).not.toBeNull();
    // The picture drawn before is still the one on screen: none closed, none drawn a second time.
    expect(drawn.length).toBe(before);
    expect(drawn.every((picture) => !picture.closed)).toBe(true);
  });

  it("reads the chats in a list drawn after the one page that read them has gone", async () => {
    const { messaging } = acme();
    const rows = vi.spyOn(messaging, "listConversations");
    // Only the page is drawn: the window's column draws no list yet.
    const container = wideWindow(new Messenger(messaging), {
      first: true,
      second: false,
      list: false,
    });
    await settle();
    expect(rows).toHaveBeenCalledTimes(1);

    act(() => show({ first: false, second: false, list: false }));
    await settle();
    // Then only the list is drawn, as on a place Messenger's entry holds.
    act(() => show({ first: false, second: false, list: true }));
    await settle();

    expect(rows).toHaveBeenCalledTimes(2);
    expect(rowNames(container)).toEqual(["Mara", "Chief"]);
    expect(rowAvatar(container, "Mara")?.querySelector("canvas")).not.toBeNull();
  });

  it("draws the list itself in a Studio window under 900px, one pane at a time", async () => {
    function NarrowTab({ messenger }: { readonly messenger: Messenger }) {
      const [open, setOpen] = useState<string | undefined>(undefined);
      return <MessengerPage messenger={messenger} slot={{ open, setOpen }} listInFrame={false} />;
    }
    const page = render(
      <StrictMode>
        <FormatLocaleProvider locale="en-GB">
          <NarrowProvider narrow>
            <NarrowTab messenger={new Messenger(acme().messaging)} />
          </NarrowProvider>
        </FormatLocaleProvider>
      </StrictMode>,
    );
    await settle();

    expect(page.querySelectorAll("nav[data-messenger-chats]")).toHaveLength(1);
    expect(rowNames(page)).toEqual(["Mara", "Chief"]);
    expect(page.querySelector('[data-part="content-pane"]')).toBeNull();

    await press(byText(page, "nav li button", "Mara"));
    expect(page.querySelector("nav[data-messenger-chats]")).toBeNull();
    const pane = page.querySelector<HTMLElement>('[data-part="content-pane"]');
    expect(pane?.tagName).not.toBe("MAIN");
    expect(page.querySelector("main")).toBeNull();
    expect(pane?.querySelector("header")?.textContent).toContain("Mara");

    await press(byText(page, "button", "Back to chats"));
    expect(page.querySelector('[data-part="content-pane"]')).toBeNull();
    expect(document.activeElement).toBe(byText(page, "nav li button", "Mara"));
  });
});

verifies("messenger.agent-pictures", () => {
  it("keeps the list's pictures and Needs you count, from one read, while its page goes and comes back", async () => {
    const { messaging, source, mara } = acme();
    messaging.addInboxItem(source.id, {
      question: "Ship the Acme page?",
      createdAt: "2026-11-28T08:00:00.000Z",
      from: { kind: "agent", agent: mara.id, name: "Mara" },
      options: [{ id: "yes", label: "Yes" }],
    });
    const reads = vi.spyOn(messaging, "readAttachment");
    const container = wideWindow(new Messenger(messaging));
    /** Mara's row shows her picture and Needs you its count: now, not once a read has landed. */
    const listIsWhole = () => {
      expect(rowAvatar(container, "Mara")?.querySelector("canvas")).not.toBeNull();
      expect(needsYouEntry(container)).toContain("1");
    };
    await settle();
    listIsWhole();

    // Overview's row, below the chats: the page goes and the list stays.
    act(() => show({ first: false, second: false, list: true }));
    listIsWhole();
    await settle();
    listIsWhole();

    // A chat picked on Overview: the page comes back.
    act(() => show(pageAndList));
    listIsWhole();
    await settle();
    listIsWhole();

    expect(reads).toHaveBeenCalledTimes(1);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.every((picture) => !picture.closed)).toBe(true);

    // The last Messenger view goes: only then are the pictures closed.
    act(() => show({ first: false, second: false, list: false }));
    expect(drawn.every((picture) => picture.closed)).toBe(true);
  });
});

verifies("messenger.open-from-quick-ask", () => {
  it("leaves quick ask's hand-overs to the Messenger's own window: a Studio tab neither takes nor listens", async () => {
    const { messaging, maraChat } = acme();
    const { opens, asked } = handOvers(maraChat.id);
    const messenger = new Messenger(messaging);
    const lookup = (key: unknown) => {
      if (key === MessengerService) return messenger;
      return key === ChatOpensService ? opens : undefined;
    };
    const context = { services: { get: lookup, find: lookup } } as unknown as WorkspaceContext;
    const page = render(
      <StrictMode>
        <FormatLocaleProvider locale="en-GB">
          <NarrowProvider narrow={false}>
            <MessengerTabPage
              context={context}
              open={undefined}
              setOpen={() => {}}
              listInFrame={false}
            />
          </NarrowProvider>
        </FormatLocaleProvider>
      </StrictMode>,
    );
    await settle();

    expect(rowNames(page)).toEqual(["Mara", "Chief"]);
    expect(asked).toEqual({ takes: 0, listens: 0 });
    expect(page.querySelector("textarea")).toBeNull();
  });
});
