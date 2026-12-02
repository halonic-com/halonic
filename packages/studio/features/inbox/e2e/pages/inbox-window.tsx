import type { ProposedRecord } from "@halonicjs/app";
import { NarrowProvider, PresentationProvider } from "@halonicjs/studio-kit";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { fakeRuns } from "../../src/fake-runs.test-helper.ts";
import { Inbox } from "../../src/inbox.ts";
import { InboxViewState } from "../../src/inbox-view-state.ts";
import type { ProposalDecisions } from "../../src/proposal-decisions.ts";
import type { RunProposalEntry } from "../../src/proposal-items.ts";
import { waitingRun } from "../../src/test-runs.test-helper.ts";
import { InboxView } from "../../src/ui/inbox-page.tsx";

/**
 * The real Inbox with 12 runs waiting, unread, as Studio's window draws it: from 900px its list in
 * the window's list column and the open item in the page beside it. `?framed` draws it as the
 * Inbox's own window does, `?onePane` one pane at a time as under 900px, and `?done` with nothing
 * waiting and 12 done proposals instead (HAL-22735). `?phone` draws it on a phone as Studio's
 * phone layout does, and `?phone&framed` as the served page's `/?app=inbox` does there, edge to
 * edge on the page's ground (`shell.phone-shortcut`). jsdom lays nothing out, so a real browser
 * measures the window.
 */
const asked = new URLSearchParams(location.search);
const framed = asked.has("framed");
const onePane = asked.has("onePane");
const phone = asked.has("phone");
const shown = 12;
const now = () => new Date("2026-11-22T10:00:00.000Z");

const waiting = Array.from({ length: shown }, (_, index) =>
  waitingRun(`run_acme${String(index).padStart(4, "0")}`, {
    lastWaitingAt: `2026-11-22T09:${String(index).padStart(2, "0")}:00.000Z`,
    waitingFor: {
      title: `Approve reply ${index + 1}?`,
      body: "Dear Ana, your refund is on its way.",
    },
  }),
);

/** Run `runId`'s settled proposal of one file, as the Done list shows it. */
function doneProposal(runId: string): RunProposalEntry {
  const record: ProposedRecord = {
    state: "proposed",
    proposal: {
      runId,
      history: "off",
      base: null,
      ref: null,
      files: [{ path: "notes/a.md", change: "modified", base: { digest: "sha256:d1" } }],
      items: ["support-triage"],
    },
    finishedAt: "2026-11-20T09:00:00.000Z",
    decisions: { "notes/a.md": "accepted" },
    settled: { at: "2026-11-21T09:00:00.000Z", why: "decided" },
  };
  return { record, run: undefined };
}

/** Decisions the page never makes: it is only measured. */
const refused = () => Promise.reject(new Error("The e2e page decides nothing."));
const proposals: ProposalDecisions = {
  accept: refused,
  compare: refused,
  choose: refused,
  reject: refused,
  undo: refused,
  settle: refused,
  remove: refused,
};

const { runs } = fakeRuns(asked.has("done") ? [] : waiting);
const done = Array.from({ length: shown }, (_, index) => doneProposal(`01JD8Q${index}`));
const inbox = new Inbox(
  { ...runs, doneProposals: async () => (asked.has("done") ? done : []) },
  now,
);
const view = new InboxViewState(inbox);

/**
 * The Inbox on a phone, on the page's ground with no frame: in Studio's phone layout, or with
 * `framed` as the served page's own window draws it.
 */
function PhoneInbox() {
  return (
    <PresentationProvider presentation="phone">
      <NarrowProvider narrow>
        <div className="flex h-dvh flex-col bg-surface">
          <InboxView
            inbox={inbox}
            view={view}
            framed={framed}
            served
            now={now}
            proposals={proposals}
          />
        </div>
      </NarrowProvider>
    </PresentationProvider>
  );
}

/** The window's frame round the Inbox: its list column, from 900px, and its page. */
function InboxWindow() {
  const [open, setOpen] = useState<string>();
  const slot = { open, setOpen };
  const props = { inbox, view, framed, now, proposals, slot };
  return (
    <PresentationProvider presentation="desktop">
      <NarrowProvider narrow={onePane}>
        <div className="flex h-dvh gap-2 bg-app-frame p-2">
          {onePane ? null : (
            <div data-window-list="" className="flex w-95 shrink-0 flex-col">
              <InboxView {...props} part="list" />
            </div>
          )}
          <main className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="h-full overflow-y-auto">
              <InboxView {...props} part={onePane ? undefined : "pane"} />
            </div>
          </main>
        </div>
      </NarrowProvider>
    </PresentationProvider>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("The Inbox page needs its #root element (inbox-window.html).");
createRoot(root).render(<StrictMode>{phone ? <PhoneInbox /> : <InboxWindow />}</StrictMode>);
