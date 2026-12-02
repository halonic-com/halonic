// @vitest-environment jsdom
import type { RunSummary } from "@halonicjs/events";
import { PresentationProvider } from "@halonicjs/studio-kit";
import type { ViewRef } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type {
  AfterCloseViewProps,
  AnsweredViewProps,
  InboxAnsweredView,
} from "../answered-view.ts";
import { fakeSetups, setupEntry } from "../fake-setups.test-helper.ts";
import { Inbox } from "../inbox.ts";
import type { InboxRuns } from "../inbox-runs.ts";
import { waitingRun } from "../test-runs.test-helper.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";
import { button, requestsStarting, settled, support } from "./request-form.test-helper.tsx";
import { cell, press, windowOf } from "./studio-window.test-helper.tsx";

// jsdom has no popover API, which the open item's More actions menu uses, and no modal dialogs.
beforeEach(() => {
  fakeModal();
  HTMLElement.prototype.showPopover = () => undefined;
  HTMLElement.prototype.hidePopover = () => undefined;
});
afterEach(() => {
  unmountAll();
  restoreModal();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
});

// The card takes no answer in its first moments open (the decision guard): tests move it on.
const clock = { now: new Date(2026, 10, 30, 10, 44) };
const now = () => clock.now;
const later = (seconds: number) => {
  clock.now = new Date(clock.now.getTime() + seconds * 1000);
};

const review = waitingRun("r43", { waitingFor: { title: "Approve this reply?", body: "" } });
const another = waitingRun("r44", { waitingFor: { title: "Send the refund?", body: "" } });
const requests = requestsStarting([support], async () => ({ runId: "r9", hubId: "local" }));

/** Runs where Approve finishes the run and takes it off the waiting list; `set` changes the list. */
function finishingRuns(initial: readonly RunSummary[]) {
  let waiting = initial;
  const runs: InboxRuns = {
    waiting: async () => waiting,
    subscribe: () => () => {},
    send: async (runId: string) => {
      waiting = waiting.filter((run) => run.id !== runId);
      return waitingRun(runId, { status: "completed" });
    },
  };
  return { runs, set: (next: readonly RunSummary[]) => (waiting = next) };
}

function DoneView({ close }: AnsweredViewProps) {
  return (
    <section>
      <h2>Your run is done.</h2>
      <button type="button" onClick={close}>
        Close
      </button>
    </section>
  );
}

/** The first run's view after Close, in short: its line and **Run again**, which opens run `r9`. */
function EmptyAfterView({ openItem }: AfterCloseViewProps) {
  return (
    <section>
      <p>Nothing needs you right now.</p>
      <button type="button" onClick={() => openItem?.({ kind: "run", hub: "local", id: "r9" })}>
        Run again
      </button>
    </section>
  );
}

const doneView: ViewRef = { view: "DoneView", load: async () => ({ DoneView }) };
const emptyAfter: ViewRef = { view: "EmptyAfterView", load: async () => ({ EmptyAfterView }) };

/** Claims an approve that finished run `r43`, with `afterClose` when given. */
function finishedApprove(afterClose?: ViewRef): InboxAnsweredView {
  return {
    claims: (item, event, after) =>
      item.runId === "r43" && event === "approve" && after === "finished",
    view: doneView,
    ...(afterClose === undefined ? {} : { afterClose }),
  };
}

/** An Inbox over `waiting` with `source`, and a way to change what waits. */
function inboxOf(source: InboxAnsweredView, waiting: readonly RunSummary[]) {
  const runs = finishingRuns(waiting);
  const inbox = new Inbox(runs.runs, now);
  inbox.addAnsweredView(source);
  const arrive = async (next: readonly RunSummary[]) => {
    runs.set(next);
    await act(async () => inbox.refresh());
    await settled();
  };
  return { inbox, arrive };
}

/** Opens `r43` from `list`, approves it in `pane` and presses `leave` on the view after. */
async function approveAndLeave(list: HTMLElement, pane: HTMLElement, leave = "Close") {
  await press(cell(list, "Approve this reply?"));
  later(61);
  await press(button(pane, "Approve"));
  await vi.waitFor(() => expect(pane.textContent).toContain("Your run is done."));
  await press(button(pane, leave));
}

/** The Inbox in one view, after Close on the view that took `r43`'s card's place. */
async function approveAndClose(source: InboxAnsweredView, waiting = [review]) {
  const { inbox, arrive } = inboxOf(source, waiting);
  const root = render(<InboxView inbox={inbox} now={now} requests={requests} />);
  await settled();
  await approveAndLeave(root, root);
  return { root, arrive };
}

// jsdom moves focus to the body when the focused element leaves the page, and the body's text
// holds every heading, so focus on the body counts as no focus.
const focusedText = () => {
  const focused = document.activeElement;
  if (!focused || focused === document.body) return "";
  return focused.textContent ?? "";
};

/** The box pulled up under the list's short line in `list`, if there is one. */
const pulledUp = (list: HTMLElement | null | undefined) =>
  list?.querySelector("[class~='-mt-12']") ?? null;

verifies("inbox.answered-view-close", () => {
  it("puts focus on the Needs you heading after Close on a view that took an answered card's place", async () => {
    const { root } = await approveAndClose(finishedApprove());
    expect(root.textContent).not.toContain("Your run is done.");
    expect(document.activeElement?.tagName).toMatch(/^H\d$/);
    expect(focusedText()).toContain("Needs you");
  });

  it("shows the view's afterClose in the empty pane while nothing waits", async () => {
    const { root } = await approveAndClose(finishedApprove(emptyAfter));
    await vi.waitFor(() => expect(root.textContent).toContain("Nothing needs you right now."));
    expect(root.querySelector("form[data-request-form]")).toBeNull();
    expect(focusedText()).toContain("Needs you");
  });

  it("shows the usual empty pane, not afterClose, while other items wait", async () => {
    const { root } = await approveAndClose(finishedApprove(emptyAfter), [review, another]);
    expect(root.textContent).not.toContain("Nothing needs you right now.");
    expect(root.querySelector("form[data-request-form]")).not.toBeNull();
  });

  it("keeps the form, and focus in Message, when Needs you empties under it", async () => {
    const { root, arrive } = await approveAndClose(finishedApprove(emptyAfter), [review, another]);
    const message = root.querySelector<HTMLElement>("form[data-request-form] textarea");
    act(() => message?.focus());
    await arrive([]);
    expect(root.textContent).not.toContain("Nothing needs you right now.");
    expect(document.activeElement).toBe(message);
  });

  it("puts focus on the Needs you heading when a card arrives while focus is in afterClose", async () => {
    const { root, arrive } = await approveAndClose(finishedApprove(emptyAfter));
    await vi.waitFor(() => expect(root.textContent).toContain("Nothing needs you right now."));
    act(() => button(root, "Run again").focus());
    await arrive([another]);
    expect(root.textContent).not.toContain("Nothing needs you right now.");
    expect(focusedText()).toContain("Needs you");
    // Gone for good: nothing waits again, and the form stays.
    await arrive([]);
    expect(root.textContent).not.toContain("Nothing needs you right now.");
  });

  it("gives the pane back to the request form from New request, with focus in Message", async () => {
    const { root } = await approveAndClose(finishedApprove(emptyAfter));
    await vi.waitFor(() => expect(root.textContent).toContain("Nothing needs you right now."));
    await press(button(root, "New request"));
    expect(root.textContent).not.toContain("Nothing needs you right now.");
    expect(document.activeElement).toBe(root.querySelector("form[data-request-form] textarea"));
  });

  it("shows the usual empty pane when afterClose can't load, and says why on the console", async () => {
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: ViewRef = {
      view: "EmptyAfterView",
      load: async () => Promise.reject(new Error("gone")),
    };
    const { root } = await approveAndClose(finishedApprove(broken));
    await vi.waitFor(() => expect(report).toHaveBeenCalled());
    expect(root.querySelector("form[data-request-form]")).not.toBeNull();
    expect(focusedText()).toContain("Needs you");
  });

  it("leaves the pane as it is after Close when the view has no afterClose", async () => {
    const { root } = await approveAndClose(finishedApprove());
    expect(root.querySelector("form[data-request-form]")).not.toBeNull();
  });

  it("drops afterClose once another item opens, so closing that one shows the usual pane", async () => {
    const { root, arrive } = await approveAndClose(finishedApprove(emptyAfter));
    await vi.waitFor(() => expect(root.textContent).toContain("Nothing needs you right now."));
    await arrive([another]);
    await press(cell(root, "Send the refund?"));
    // Mark as unread closes the item, as Not now does.
    const more = root.querySelector<HTMLElement>('header button[aria-label^="More actions for"]');
    await press(more);
    const menu = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
    await press(menu.find((each) => each.textContent === "Mark as unread"));
    // Answered elsewhere since: nothing waits again, but afterClose went when the item opened.
    await arrive([]);
    expect(root.textContent).not.toContain("Nothing needs you right now.");
    expect(root.querySelector("form[data-request-form]")).not.toBeNull();
  });

  it("puts focus on the list column's Needs you heading, and afterClose shows in the page beside it", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const { listColumn, page } = await windowOf({ inbox, now, requests, wide: true });
    await approveAndLeave(listColumn, page);
    await vi.waitFor(() => expect(page.textContent).toContain("Nothing needs you right now."));
    expect(listColumn.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.tagName).toMatch(/^H\d$/);
    expect(focusedText()).toContain("Needs you");
  });

  it("gives the page's pane back to the form from New request in the window's list column", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const { listColumn, page } = await windowOf({ inbox, now, requests, wide: true });
    await approveAndLeave(listColumn, page);
    await vi.waitFor(() => expect(page.textContent).toContain("Nothing needs you right now."));
    await press(button(listColumn, "New request"));
    expect(page.textContent).not.toContain("Nothing needs you right now.");
    expect(document.activeElement).toBe(page.querySelector("form[data-request-form] textarea"));
  });

  it("opens no request sheet when the window narrows after the list column's New request", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const { listColumn, page, resize } = await windowOf({ inbox, now, requests, wide: true });
    await approveAndLeave(listColumn, page);
    await press(button(listColumn, "New request"));
    await resize(false);
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("shows the form, not afterClose, when the window widens after New request in a narrow one", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const { page, resize } = await windowOf({ inbox, now, requests, wide: false });
    await approveAndLeave(page, page);
    await press(button(page, "New request"));
    await resize(true);
    expect(page.textContent).not.toContain("Nothing needs you right now.");
  });

  it("puts focus on the Needs you heading after Back to Inbox in a narrow window", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const { page } = await windowOf({ inbox, now, requests, wide: false });
    await approveAndLeave(page, page, "Back to Inbox");
    expect(page.textContent).not.toContain("Your run is done.");
    expect(document.activeElement?.tagName).toMatch(/^H\d$/);
    expect(focusedText()).toContain("Needs you");
  });
});

verifies("inbox.answered-view-close-one-pane", () => {
  it("shows afterClose with Run again under the list in a narrow window, and opens its run", async () => {
    const openItem = vi.fn();
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const { page } = await windowOf({ inbox, now, requests, wide: false, openPage: openItem });
    await approveAndLeave(page, page);
    const list = page.querySelector<HTMLElement>('[data-pane="list"]');
    await vi.waitFor(() => expect(list?.textContent).toContain("Nothing needs you right now."));
    expect(list?.textContent).toContain("Nothing is waiting for you.");
    expect(focusedText()).toContain("Needs you");
    const buttons = [...page.querySelectorAll("button")].filter(
      (each) => each.textContent === "Run again",
    );
    expect(buttons).toHaveLength(1);
    await press(buttons[0]);
    expect(openItem).toHaveBeenCalledWith({ kind: "run", hub: "local", id: "r9" });
  });

  it("pulls afterClose up to 8px under the list's short line, so they read as one (HAL-22735)", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const { page } = await windowOf({ inbox, now, requests, wide: false, openPage: vi.fn() });
    await approveAndLeave(page, page);
    const list = page.querySelector<HTMLElement>('[data-pane="list"]');
    await vi.waitFor(() => expect(list?.textContent).toContain("Nothing needs you right now."));
    // jsdom lays nothing out: the pull-up past the line's 32px and the view's 24px is the check.
    expect(pulledUp(list)?.textContent).toContain("Nothing needs you right now.");
  });

  it("doesn't pull afterClose up over a Fixed setup row that stays listed (HAL-22735)", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const fixed = setupEntry("acct-1", new Date(2026, 10, 30, 9).toISOString(), { fixed: true });
    inbox.addSetupSource(fakeSetups("google", [fixed]).source);
    await settled();
    const { page } = await windowOf({ inbox, now, requests, wide: false, openPage: vi.fn() });
    await approveAndLeave(page, page);
    const list = page.querySelector<HTMLElement>('[data-pane="list"]');
    await vi.waitFor(() => expect(list?.textContent).toContain("Nothing needs you right now."));
    expect(list?.textContent).toContain("Set up Google for x@example.com");
    expect(pulledUp(list)).toBeNull();
  });

  it("keeps afterClose's own elements when the last listed row goes, so it keeps its state (HAL-22735)", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const fixed = setupEntry("acct-1", new Date(2026, 10, 30, 9).toISOString(), { fixed: true });
    const setups = fakeSetups("google", [fixed]);
    inbox.addSetupSource(setups.source);
    await settled();
    const { page } = await windowOf({ inbox, now, requests, wide: false, openPage: vi.fn() });
    await approveAndLeave(page, page);
    const list = page.querySelector<HTMLElement>('[data-pane="list"]');
    await vi.waitFor(() => expect(list?.textContent).toContain("Nothing needs you right now."));
    const runAgain = button(page, "Run again");
    await act(async () => setups.change([]));
    await vi.waitFor(() => expect(pulledUp(list)).not.toBeNull());
    expect(button(page, "Run again")).toBe(runAgain);
  });

  it("pulls nothing up while afterClose loads, so the next block keeps its place (HAL-22735)", async () => {
    const loading: ViewRef = { view: "EmptyAfterView", load: () => new Promise(() => {}) };
    const { inbox } = inboxOf(finishedApprove(loading), [review]);
    const { page } = await windowOf({ inbox, now, requests, wide: false, openPage: vi.fn() });
    await approveAndLeave(page, page);
    const list = page.querySelector<HTMLElement>('[data-pane="list"]');
    await vi.waitFor(() => expect(list?.textContent).toContain("Nothing is waiting for you."));
    expect(pulledUp(list)).toBeNull();
  });

  it("shows afterClose with Run again under the list on a phone, over the list's short line", async () => {
    const openItem = vi.fn();
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review]);
    const root = render(
      <PresentationProvider presentation="phone">
        <InboxView inbox={inbox} now={now} requests={requests} openPage={openItem} />
      </PresentationProvider>,
    );
    await settled();
    await approveAndLeave(root, root);
    const list = root.querySelector<HTMLElement>('[data-pane="list"]');
    await vi.waitFor(() => expect(list?.textContent).toContain("Nothing needs you right now."));
    expect(list?.textContent).toContain("Nothing is waiting for you.");
    expect(list?.textContent).not.toContain("Approvals and questions from your runs show up here.");
    expect(focusedText()).toContain("Needs you");
    const buttons = [...root.querySelectorAll("button")].filter(
      (each) => each.textContent === "Run again",
    );
    expect(buttons).toHaveLength(1);
    await press(buttons[0]);
    expect(openItem).toHaveBeenCalledWith({ kind: "run", hub: "local", id: "r9" });
  });

  it("shows no afterClose under the list in a narrow window while other items wait", async () => {
    const { inbox } = inboxOf(finishedApprove(emptyAfter), [review, another]);
    const { page } = await windowOf({ inbox, now, requests, wide: false });
    await approveAndLeave(page, page);
    expect(page.textContent).toContain("Send the refund?");
    expect(page.textContent).not.toContain("Nothing needs you right now.");
  });
});
