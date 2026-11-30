// Helper for the headless test: the Inbox booted with no screens, run in Vitest and in a fresh Node.
import type { CommandSpec, ListChange, ListPage, ListRange } from "@halonicjs/app";
import type { RunSummary } from "@halonicjs/events";
import { type EmittedEvent, fakeService, HeadlessApp } from "@halonicjs/testing-headless-app";
import { inboxFeature } from "./feature.ts";
import type { AnswerSent, InboxRow, InboxView } from "./inbox-reader.ts";
import type { InboxRuns } from "./inbox-runs.ts";
import { InboxReaderService, InboxRunsService, InboxService } from "./service-keys.ts";
import { pendingApproval, waitingRun } from "./test-runs.test-helper.ts";

type InboxCommands = {
  "inbox.page": CommandSpec<{ range: ListRange; view?: InboxView }, ListPage<InboxRow>>;
  "inbox.approve": CommandSpec<{ id: string }, AnswerSent>;
  "inbox.reject": CommandSpec<{ id: string }, AnswerSent>;
};
type InboxEvents = { "inbox.changed": ListChange<InboxRow> };

/** What the headless Inbox did: each command's reply and every event, in order. */
export interface HeadlessInboxRun {
  readonly page: ListPage<InboxRow>;
  readonly approved: AnswerSent;
  readonly rejected: AnswerSent;
  readonly events: readonly EmittedEvent[];
  /** The answers the runs received, as `<run>:<event>`. */
  readonly sent: readonly string[];
}

/** Three runs that each wait on one tool call, the newest last; an answer ends the run's wait. */
function acmeRuns(): { runs: InboxRuns; sent: string[] } {
  let waiting: readonly RunSummary[] = ["r1", "r2", "r3"].map((id, index) =>
    waitingRun(id, {
      approvals: [
        pendingApproval(`call-${id}`, "notes__create_note", `2026-11-10T10:0${index}:00.000Z`),
      ],
    }),
  );
  const listeners = new Set<() => void>();
  const sent: string[] = [];
  const runs: InboxRuns = {
    waiting: async () => waiting,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send: async (runId, event) => {
      sent.push(`${runId}:${event}`);
      waiting = waiting.filter((run) => run.id !== runId);
      for (const listener of listeners) listener();
      return waitingRun(runId, { status: "running" });
    },
  };
  return { runs, sent };
}

/** Resolves once the Inbox has loaded its first list. */
function loaded(app: HeadlessApp<InboxCommands, InboxEvents>): Promise<void> {
  const inbox = app.service(InboxService);
  return new Promise((resolve) => {
    if (inbox.state.loaded) return resolve();
    const stop = inbox.subscribe(() => {
      if (!inbox.state.loaded) return;
      stop();
      resolve();
    });
  });
}

/**
 * Boots the Inbox feature with no screens on three waiting runs, bridges its `InboxReader` to
 * the app's buses, reads the two newest items as one range, approves the first and rejects
 * (dismisses) the second. The headless test runs it in Vitest and in a fresh Node.
 */
export async function run(): Promise<HeadlessInboxRun> {
  const { runs, sent } = acmeRuns();
  const app = HeadlessApp.boot<InboxCommands, InboxEvents>({
    features: [inboxFeature],
    fakes: [fakeService(InboxRunsService, runs)],
  });
  try {
    await loaded(app);
    const reader = app.service(InboxReaderService);
    reader.subscribe((change) => app.events.emit("inbox.changed", change));
    app.commands.register("inbox.page", ({ range, view }) => reader.page(range, view));
    app.commands.register("inbox.approve", ({ id }) => reader.approve(id));
    app.commands.register("inbox.reject", ({ id }) => reader.reject(id));

    const page = await app.send("inbox.page", {
      range: { from: "index", start: 0, count: 2 },
      view: { kind: "approval" },
    });
    const [first, second] = page.items;
    if (first === undefined || second === undefined) {
      throw new Error("The headless Inbox listed fewer than two items.");
    }
    const approved = await app.send("inbox.approve", { id: first.id });
    const rejected = await app.send("inbox.reject", { id: second.id });
    return { page, approved, rejected, events: app.emitted(), sent };
  } finally {
    app.service(InboxService).dispose();
    await app.close();
  }
}
