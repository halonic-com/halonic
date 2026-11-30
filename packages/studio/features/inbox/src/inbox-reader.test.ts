import type { RunSummary } from "@halonicjs/events";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import { fakeSetups } from "./fake-setups.test-helper.ts";
import { Inbox } from "./inbox.ts";
import { InboxItemGoneError, inboxReader } from "./inbox-reader.ts";
import type { InboxRuns } from "./inbox-runs.ts";
import { waitingRun } from "./test-runs.test-helper.ts";

/** Runs whose waiting list a test sets, with every answer the Inbox sends recorded. */
function fakeRuns(initial: readonly RunSummary[]) {
  let waiting = initial;
  const send = vi.fn(async (runId: string) => waitingRun(runId));
  const runs: InboxRuns = {
    waiting: async () => waiting,
    subscribe: () => () => {},
    send,
  };
  return {
    runs,
    send,
    change: (next: readonly RunSummary[]) => {
      waiting = next;
    },
  };
}

const firstReview = waitingRun("r1", {
  state: "review",
  waitingFor: { title: "Approve this draft?", body: "" },
  lastWaitingAt: "2026-11-10T10:40:00.000Z",
});

function firstRowId(inbox: Inbox): string {
  const [row] = inboxReader(inbox).page({ from: "index", start: 0, count: 10 }).items;
  if (row === undefined) throw new Error("expected a row");
  return row.id;
}

verifies("inbox.ranged-reads", () => {
  it("refuses an answer by the id of a wait the run has left, though it waits at the same step again", async () => {
    const fake = fakeRuns([firstReview]);
    const inbox = new Inbox(fake.runs);
    await inbox.refresh();
    const readId = firstRowId(inbox);
    expect(readId).toBe("r1:review@2026-11-10T10:40:00.000Z");

    // A loop such as draft → review → draft → review: the run waits at `review` again.
    fake.change([{ ...firstReview, lastWaitingAt: "2026-11-10T10:52:00.000Z" }]);
    await inbox.refresh();
    expect(firstRowId(inbox)).not.toBe(readId);

    await expect(inboxReader(inbox).approve(readId)).rejects.toThrow(InboxItemGoneError);
    expect(fake.send).not.toHaveBeenCalled();
  });

  it("refuses an answer by the id of an item answered already", async () => {
    const fake = fakeRuns([firstReview]);
    const inbox = new Inbox(fake.runs);
    await inbox.refresh();
    const reader = inboxReader(inbox);
    const readId = firstRowId(inbox);

    await expect(reader.approve(readId)).resolves.toMatchObject({ id: readId });
    await expect(reader.approve(readId)).rejects.toThrow(InboxItemGoneError);
    expect(fake.send).toHaveBeenCalledTimes(1);
  });

  it("refuses an answer by the id of a setup row", async () => {
    const fake = fakeRuns([]);
    const inbox = new Inbox(fake.runs);
    const google = fakeSetups("google", [
      {
        account: "acct-1",
        title: "Set up Google for acme",
        progress: "Step 1 of 7",
        changedAt: "2026-11-10T10:00:00.000Z",
      },
    ]);
    inbox.addSetupSource(google.source);
    await inbox.refresh();
    const setupId = firstRowId(inbox);
    expect(setupId).toBe("setup:google:acct-1");

    await expect(inboxReader(inbox).reject(setupId)).rejects.toThrow(InboxItemGoneError);
    expect(fake.send).not.toHaveBeenCalled();
  });
});
