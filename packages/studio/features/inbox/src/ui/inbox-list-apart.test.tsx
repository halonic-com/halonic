// @vitest-environment jsdom

import { NarrowProvider, PresentationProvider } from "@halonicjs/studio-kit";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { StoredReadMarks } from "../read-marks.ts";
import { pendingApproval, waitingRun } from "../test-runs.test-helper.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { renderWithUpdate, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";
import type { InboxViewProps } from "./inbox-view-props.ts";
import { button, requestsStarting, settled, support } from "./request-form.test-helper.tsx";

beforeEach(() => {
  fakeModal();
  // jsdom has no popovers; the header's ··· menu opens and closes one.
  HTMLElement.prototype.showPopover = () => undefined;
  HTMLElement.prototype.hidePopover = () => undefined;
});
afterEach(() => {
  unmountAll();
  restoreModal();
  Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
});

const at = (hour: number, minute: number) => new Date(2026, 10, 8, hour, minute).toISOString();
const now = () => new Date(2026, 10, 8, 10, 43);

// Newest first in the list: create_note, send_invoice, "Approve this reply?".
const notes = waitingRun("r1", {
  approvals: [pendingApproval("call-1", "notes-mcp__create_note", at(10, 42))],
});
const invoice = waitingRun("r2", {
  approvals: [pendingApproval("call-2", "billing__send_invoice", at(10, 40))],
});
const review = waitingRun("r3", {
  lastWaitingAt: at(9, 0),
  waitingFor: { title: "Approve this reply?", body: "" },
});

type WindowProps = Omit<InboxViewProps, "slot" | "part"> & { readonly wide: boolean };

/**
 * The Inbox as Studio's window draws it. From 900px (`wide`) the list is in the window's list
 * column and the page is beside it, and they share the tab's open item; under 900px the page draws
 * the whole Inbox, one pane at a time, with the same open item.
 */
function StudioWindow({ wide, ...view }: WindowProps) {
  const [open, setOpen] = useState<string>();
  const slot = { open, setOpen };
  return (
    <PresentationProvider presentation="desktop">
      <NarrowProvider narrow={!wide}>
        <div data-window-list="">
          {wide ? <InboxView {...view} slot={slot} part="list" /> : null}
        </div>
        <div data-page="">
          <InboxView {...view} slot={slot} part={wide ? "pane" : undefined} />
        </div>
      </NarrowProvider>
    </PresentationProvider>
  );
}

async function openWindow(view: Partial<WindowProps> = {}) {
  const inbox = new Inbox(fakeRuns([notes, invoice, review]).runs, now);
  inbox.readMarks = new StoredReadMarks(null);
  const props = { inbox, now, wide: true, ...view };
  const { container, update } = renderWithUpdate(<StudioWindow {...props} />);
  await settled();
  const part = (name: string) => container.querySelector(`[data-${name}]`) as HTMLElement;
  return {
    listColumn: part("window-list"),
    page: part("page"),
    resize: async (wide: boolean) => {
      update(<StudioWindow {...props} wide={wide} />);
      await settled();
    },
  };
}

function cell(list: HTMLElement, title: string): HTMLElement {
  const cells = list.querySelectorAll<HTMLElement>('[role="grid"] [role="gridcell"]');
  const found = [...cells].find((each) => each.textContent?.includes(title));
  if (found === undefined) throw new Error(`no row "${title}"`);
  return found;
}

async function press(element: Element | null | undefined) {
  if (!(element instanceof HTMLElement)) throw new Error("nothing to press");
  await act(async () => {
    element.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    element.click();
  });
  await settled();
}

const currentRow = (list: HTMLElement) =>
  list.querySelector('tr[aria-current="true"]')?.textContent ?? "";
const openTitle = (page: HTMLElement) => page.querySelector("section h2")?.textContent;

/** Two cards from Chief, from the source "Paperclip · Acme", which make one row. */
function cardsFromChief(): FakeAgentMessaging {
  const messaging = new FakeAgentMessaging({ now: () => new Date(2026, 10, 8, 10, 0) });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const chief = messaging.addAgent(source.id, { name: "Chief" });
  const from = { kind: "agent", agent: chief.id, name: "Chief" } as const;
  messaging.addInboxItem(source.id, { question: "Ship the release today?", from });
  messaging.addInboxItem(source.id, { question: "Merge the fix?", from });
  return messaging;
}

verifies("inbox.list-column", () => {
  it("draws one list, in the window's list column, and the open item alone in the page", async () => {
    const { listColumn, page } = await openWindow();
    expect(document.querySelectorAll('[data-pane="list"]')).toHaveLength(1);
    expect(listColumn.querySelector('[data-pane="list"]')).not.toBeNull();
    expect(listColumn.querySelector("h2")?.textContent).toBe("Inbox");
    expect(listColumn.querySelector("h1")).toBeNull();
    expect(listColumn.querySelector('[data-pane="item"]')).toBeNull();
    // The window's column sets the width: the list has no 34 % column of its own there.
    expect(listColumn.querySelector(".max-w-95")).toBeNull();
    expect(page.querySelector('[data-pane="list"]')).toBeNull();
    expect(page.querySelector('[data-pane="item"]')).not.toBeNull();
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(page.querySelector("h1")?.textContent).toBe("Inbox");
    expect(page.querySelector("h1")?.classList.contains("sr-only")).toBe(true);
  });

  it("opens in the page the row picked in the list column, with focus on its card", async () => {
    const { listColumn, page } = await openWindow();
    await press(cell(listColumn, "Approve this reply?"));
    expect(openTitle(page)).toBe("Approve this reply?");
    expect(document.activeElement).toBe(page.querySelector("section h2"));
    expect(currentRow(listColumn)).toContain("Approve this reply?");
  });

  it("opens an agent's row in the page, and one of the Inbox's own takes its place", async () => {
    const { listColumn, page } = await openWindow({ agentMessaging: cardsFromChief() });
    await press(cell(listColumn, "Chief"));
    expect(page.textContent).toContain("Ship the release today?");
    expect(page.textContent).toContain("Merge the fix?");
    expect(currentRow(listColumn)).toContain("Chief");

    await press(cell(listColumn, "Approve this reply?"));
    expect(openTitle(page)).toBe("Approve this reply?");
    expect(page.textContent).not.toContain("Ship the release today?");
    expect(currentRow(listColumn)).toContain("Approve this reply?");
  });

  it("marks the open item unread from the page, with focus back on its row in the list column", async () => {
    const { listColumn, page } = await openWindow();
    const isNew = (title: string) =>
      cell(listColumn, title).querySelector("[data-unread]") !== null;
    await press(cell(listColumn, "create_note"));
    expect(isNew("create_note")).toBe(false);

    await press(page.querySelector('header button[aria-label^="More actions for"]'));
    const menu = [...document.querySelectorAll("[role=menuitem]")];
    await press(menu.find((each) => each.textContent === "Mark as unread"));
    expect(openTitle(page)).toBeUndefined();
    expect(document.activeElement).toBe(cell(listColumn, "create_note"));
    expect(isNew("create_note")).toBe(true);
  });

  it("steps one row with J, not once for the list column and once for the page", async () => {
    const { listColumn } = await openWindow();
    await press(cell(listColumn, "create_note"));
    await act(async () => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }),
      );
    });
    await settled();
    expect(currentRow(listColumn)).toContain("send_invoice");
  });

  it("puts focus on the page's Message from New request in the list column", async () => {
    const requests = requestsStarting([support], async () => ({ runId: "r9", hubId: "local" }));
    const { listColumn, page } = await openWindow({ requests });
    await press(cell(listColumn, "create_note"));
    expect(page.querySelector("form[data-request-form]")).toBeNull();

    await press(button(listColumn, "New request"));
    const message = page.querySelector("form[data-request-form] textarea");
    expect(message).not.toBeNull();
    expect(document.activeElement).toBe(message);
  });

  it("reads out once how an agent's row ended", async () => {
    const messaging = new FakeAgentMessaging({ now: () => new Date(2026, 10, 8, 10, 0) });
    const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
    const from = { kind: "person", name: "Ada" } as const;
    const item = messaging.addInboxItem(source.id, { question: "Ship the release?", from });
    const announce = vi.fn<(line: string) => void>();
    await openWindow({ agentMessaging: messaging, announce });

    await act(async () => messaging.closeElsewhere(item.id, "expired"));
    await settled();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce.mock.calls[0]?.[0]).toContain("Ship the release?: Expired");
  });

  it("keeps what's open when the window crosses 900px, both ways", async () => {
    const { listColumn, page, resize } = await openWindow();
    await press(cell(listColumn, "Approve this reply?"));
    const card = page.querySelector("section");

    await resize(false);
    expect(listColumn.querySelector('[data-pane="list"]')).toBeNull();
    expect(page.querySelector("section")).toBe(card);
    // Under 900px the page draws the list itself, hidden while the item is open.
    expect(page.querySelector('[data-pane="list"]')?.classList.contains("hidden")).toBe(true);

    await resize(true);
    expect(page.querySelector("section")).toBe(card);
    expect(page.querySelector('[data-pane="list"]')).toBeNull();
    expect(currentRow(listColumn)).toContain("Approve this reply?");
  });
});
