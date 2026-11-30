// @vitest-environment jsdom
import type { RunSummary } from "@halonicjs/events";
import type { ViewRef } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AnsweredViewProps, InboxAnsweredView } from "../answered-view.ts";
import { Inbox } from "../inbox.ts";
import type { InboxRuns } from "../inbox-runs.ts";
import { waitingRun } from "../test-runs.test-helper.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";
import { press } from "./wait-card.test-helper.tsx";

// jsdom has no popover API, which the open item's More actions menu uses.
beforeEach(() => {
  HTMLElement.prototype.showPopover = () => undefined;
  HTMLElement.prototype.hidePopover = () => undefined;
});
afterEach(() => {
  unmountAll();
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

/** Runs where Approve finishes the run and takes it off the waiting list. */
function finishingRuns(initial: readonly RunSummary[]): InboxRuns {
  let waiting = initial;
  return {
    waiting: async () => waiting,
    subscribe: () => () => {},
    send: async (runId: string) => {
      waiting = waiting.filter((run) => run.id !== runId);
      return waitingRun(runId, { status: "completed" });
    },
  };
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

function EmptyAfterView() {
  return <p>Nothing needs you right now.</p>;
}

const doneView: ViewRef = { view: "DoneView", load: async () => ({ DoneView }) };
const emptyAfter: ViewRef = { view: "EmptyAfterView", load: async () => ({ EmptyAfterView }) };

/** Claims an approve that finished the run, with `afterClose` when given. */
function finishedApprove(afterClose?: ViewRef): InboxAnsweredView {
  return {
    claims: (_item, event, after) => event === "approve" && after === "finished",
    view: doneView,
    ...(afterClose === undefined ? {} : { afterClose }),
  };
}

function row(root: HTMLElement, title: string): HTMLElement {
  const cells = [...root.querySelectorAll<HTMLElement>('[role="grid"] [role="gridcell"]')];
  const found = cells.find((cell) => cell.textContent?.includes(title));
  if (found === undefined) throw new Error(`no row "${title}"`);
  return found;
}

/** The first button whose text starts with `name`. */
function button(root: HTMLElement, name: string): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((each) =>
    each.textContent?.startsWith(name),
  );
  if (found === undefined) throw new Error(`no button "${name}"`);
  return found;
}

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Opens `r43`, approves it and closes the view that took its card's place. */
async function approveAndClose(source: InboxAnsweredView, waiting = [review]) {
  const inbox = new Inbox(finishingRuns(waiting), now);
  inbox.addAnsweredView(source);
  const root = render(<InboxView inbox={inbox} now={now} />);
  await settled();
  await act(async () => row(root, "Approve this reply?").click());
  await settled();
  later(61);
  await press(button(root, "Approve"));
  await vi.waitFor(() => expect(root.textContent).toContain("Your run is done."));
  await press(button(root, "Close"));
  await settled();
  return root;
}

verifies("inbox.answered-view-close", () => {
  it("puts focus on the Needs you heading after Close on a view that took an answered card's place", async () => {
    const root = await approveAndClose(finishedApprove());
    expect(root.textContent).not.toContain("Your run is done.");
    expect(document.activeElement?.tagName).toMatch(/^H\d$/);
    expect(document.activeElement?.textContent).toContain("Needs you");
  });

  it("shows the view's afterClose in the empty pane, until another item opens", async () => {
    const root = await approveAndClose(finishedApprove(emptyAfter), [review, another]);
    await vi.waitFor(() => expect(root.textContent).toContain("Nothing needs you right now."));
    expect(document.activeElement?.textContent).toContain("Needs you");

    await act(async () => row(root, "Send the refund?").click());
    await settled();
    expect(root.textContent).not.toContain("Nothing needs you right now.");
    // Mark as unread closes the item, as Not now does.
    const more = root.querySelector<HTMLElement>('header button[aria-label^="More actions for"]');
    if (more === null) throw new Error("no More actions");
    await press(more);
    const menu = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
    const markUnread = menu.find((each) => each.textContent === "Mark as unread");
    if (markUnread === undefined) throw new Error("no Mark as unread");
    await press(markUnread);
    await settled();
    expect(root.textContent).toContain("Pick something on the left to see it here.");
    expect(root.textContent).not.toContain("Nothing needs you right now.");
  });

  it("leaves the pane as it is after Close when the view has no afterClose", async () => {
    const root = await approveAndClose(finishedApprove());
    expect(root.textContent).toContain("Approvals and questions from your runs show up here.");
  });
});
