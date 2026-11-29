// @vitest-environment jsdom

import type { Decision, ProposedRecord } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { fakeSetups, setupEntry } from "../fake-setups.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { setupKey } from "../inbox-items.ts";
import type { ProposalDecisions } from "../proposal-decisions.ts";
import { readKey, StoredReadMarks } from "../read-marks.ts";
import type { SetupFocus, SetupViewProps } from "../setup-source.ts";
import { pendingApproval, waitingRun } from "../test-runs.test-helper.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { unmountAll } from "../test-support/render.tsx";
import { requestsStarting, settled, support } from "./request-form.test-helper.tsx";
import { cell, press, type WindowProps, windowOf } from "./studio-window.test-helper.tsx";

beforeEach(fakeModal);
afterEach(() => {
  unmountAll();
  restoreModal();
});

const at = (hour: number, minute: number) => new Date(2026, 10, 8, hour, minute).toISOString();
const now = () => new Date(2026, 10, 8, 10, 43);
const notes = waitingRun("r1", {
  approvals: [pendingApproval("call-1", "notes-mcp__create_note", at(10, 42))],
});
const setupTitle = "Set up Google for x@example.com";
const setupItemKey = setupKey("google", "acct-1");
const openTitle = (page: HTMLElement) => page.querySelector("section h2")?.textContent;

/**
 * The window on an Inbox with one approval and Google's setup of one account, whose view says what
 * it was asked to reach each time it opens.
 */
async function openWithSetup(view: Partial<WindowProps> = {}) {
  const inbox = new Inbox(fakeRuns([notes]).runs, now);
  inbox.readMarks = new StoredReadMarks(null);
  const asked: (SetupFocus | undefined)[] = [];
  function GoogleSetupView({ item, focus }: SetupViewProps) {
    asked.push(focus);
    return (
      <section>
        <h2 tabIndex={-1}>{item.progress}</h2>
      </section>
    );
  }
  const google = fakeSetups("google", [setupEntry("acct-1", at(9, 0))], {
    view: { view: "GoogleSetupView", load: async () => ({ GoogleSetupView }) },
  });
  inbox.addSetupSource(google.source);
  await settled();
  const drawn = await windowOf({ inbox, now, wide: true, ...view });
  return { ...drawn, inbox, google, asked };
}

verifies("inbox.list-column", () => {
  it("hands the page what an ask to open pointed at, not the list column", async () => {
    const { page, inbox, asked } = await openWithSetup();
    await act(async () => inbox.openSetup("google", "acct-1", "secret"));
    await settled();
    expect(openTitle(page)).toBe("Step 4 of 7 · Scopes");
    expect(asked.at(-1)).toBe("secret");
  });

  it("asks for nothing when the setup opens again from its row in the list column", async () => {
    const { listColumn, page, inbox, asked } = await openWithSetup();
    await act(async () => inbox.openSetup("google", "acct-1", "secret"));
    await settled();
    await press(cell(listColumn, "create_note"));
    expect(openTitle(page)).toContain("create_note");

    asked.length = 0;
    await press(cell(listColumn, setupTitle));
    expect(openTitle(page)).toBe("Step 4 of 7 · Scopes");
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((focus) => focus === undefined)).toBe(true);
  });

  it("keeps a fixed setup open in the page when the list column goes", async () => {
    const { listColumn, page, inbox, google, resize } = await openWithSetup();
    // Fixed elsewhere: the source keeps the item until the Inbox says it isn't open any more.
    await act(async () => google.change([setupEntry("acct-1", at(9, 0), { fixed: true })]));
    await settled();
    await press(cell(listColumn, setupTitle));
    const release = vi.spyOn(inbox, "releaseSetup");

    await resize(false);
    expect(release).not.toHaveBeenCalled();
    expect(openTitle(page)).toBe("Step 4 of 7 · Scopes");
    expect(inbox.state.items.map((item) => item.key)).toContain(setupItemKey);
  });

  it("puts the text another page sent into the page's Message, with focus there", async () => {
    const requests = requestsStarting([support], async () => ({ runId: "r9", hubId: "local" }));
    const { page, inbox } = await openWithSetup({ requests });
    await act(async () => inbox.requestNewRequest("Refund order #1042"));
    await settled();
    const message = page.querySelector<HTMLTextAreaElement>("form[data-request-form] textarea");
    expect(message?.value).toBe("Refund order #1042");
    expect(document.activeElement).toBe(message);
  });

  it("settles once a proposal a closed window left decided", async () => {
    const decision: Decision = "accepted";
    let record: ProposedRecord = {
      state: "proposed",
      proposal: {
        runId: "01JD8Q",
        history: "off",
        base: null,
        ref: null,
        files: [{ path: "notes/a.md", change: "modified", base: { digest: "sha256:d1" } }],
        items: ["support-triage"],
      },
      finishedAt: "2026-11-08T08:00:00.000Z",
      decisions: { "notes/a.md": decision },
    };
    const settle = vi.fn(async () => {
      record = { ...record, settled: { at: "2026-11-08T09:00:00.000Z", why: "decided" } };
    });
    const proposals = {
      accept: vi.fn(),
      reject: vi.fn(),
      undo: vi.fn(),
      settle,
      remove: vi.fn(),
      compare: vi.fn(),
      choose: vi.fn(),
    } satisfies ProposalDecisions;
    const entries = (done: boolean) =>
      (record.settled !== undefined) === done ? [{ record, run: undefined }] : [];
    const inbox = new Inbox({
      ...fakeRuns([]).runs,
      proposals: async () => entries(false),
      doneProposals: async () => entries(true),
    });
    await settled();
    await windowOf({ inbox, now, wide: true, proposals });
    await settled();
    expect(settle).toHaveBeenCalledExactlyOnceWith("01JD8Q");
  });
});

verifies("inbox.page", () => {
  it("opens with nothing open when you come back to the Inbox in the tab", async () => {
    const drawn = await openWithSetup();
    await press(cell(drawn.listColumn, setupTitle));
    await drawn.leave();
    await drawn.leave(false);
    expect(openTitle(drawn.page)).toBeUndefined();
    expect(drawn.listColumn.querySelector('tr[aria-current="true"]')).toBeNull();
    expect(drawn.page.textContent).toContain("Pick something on the left to see it here.");
  });

  it("opens the item another page asked for while you were away", async () => {
    const drawn = await openWithSetup();
    await press(cell(drawn.listColumn, "create_note"));
    await drawn.leave();
    drawn.inbox.openSetup("google", "acct-1");
    await drawn.leave(false);
    expect(openTitle(drawn.page)).toBe("Step 4 of 7 · Scopes");
  });

  it("opens the item another page asked for in React's StrictMode", async () => {
    const drawn = await openWithSetup({ strict: true });
    await press(cell(drawn.listColumn, "create_note"));
    await drawn.leave();
    drawn.inbox.openSetup("google", "acct-1");
    await drawn.leave(false);
    expect(openTitle(drawn.page)).toBe("Step 4 of 7 · Scopes");
  });
});

verifies("inbox.read-marks", () => {
  it("keeps an item new that became new again while you were away", async () => {
    const drawn = await openWithSetup();
    const isNew = () => cell(drawn.listColumn, "create_note").querySelector("[data-unread]");
    await press(cell(drawn.listColumn, "create_note"));
    expect(isNew()).toBeNull();
    const item = drawn.inbox.state.items.find((each) => each.key !== setupItemKey);
    if (item === undefined) throw new Error("no approval");

    await drawn.leave();
    drawn.inbox.readMarks?.markUnread(readKey(item));
    await drawn.leave(false);
    expect(isNew()).not.toBeNull();
  });
});

verifies("inbox.secret-hold", () => {
  it("keeps a note set aside for the open approval until you open its card again", async () => {
    const drawn = await openWithSetup();
    await press(cell(drawn.listColumn, "create_note"));
    const key = drawn.inbox.state.items.find((each) => each.key !== setupItemKey)?.key ?? "";

    await drawn.leave();
    drawn.inbox.setAside(key, "the secret is in the vault");
    await drawn.leave(false);
    expect(drawn.inbox.peekAside(key)).toBe("the secret is in the vault");

    await press(cell(drawn.listColumn, "create_note"));
    expect(drawn.inbox.peekAside(key)).toBeUndefined();
  });
});
