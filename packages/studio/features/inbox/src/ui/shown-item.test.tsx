// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { InboxViewState } from "../inbox-view-state.ts";
import { reopenItem } from "../shown-item.ts";
import { pendingApproval, waitingRun } from "../test-runs.test-helper.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";

beforeEach(fakeModal);
afterEach(() => {
  unmountAll();
  restoreModal();
});

const at = (hour: number, minute: number) => new Date(2026, 10, 8, hour, minute).toISOString();

const notes = waitingRun("r1", {
  approvals: [pendingApproval("call-1", "notes-mcp__create_note", at(10, 42))],
});
const review = waitingRun("r2", {
  lastWaitingAt: at(9, 0),
  waitingFor: { title: "Approve this reply?", body: "" },
});

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** The key of the review item, as a loaded Inbox lists it. */
async function reviewKey(): Promise<string> {
  const inbox = new Inbox(fakeRuns([notes, review]).runs);
  await inbox.refresh();
  const key = inbox.state.items.find((item) => item.key.includes("r2"))?.key;
  inbox.dispose();
  if (key === undefined) throw new Error("no review item");
  return key;
}

verifies("inbox.window-item", () => {
  describe("reopenItem", () => {
    it("waits for the list, then opens the kept item while it is still in it", async () => {
      const key = await reviewKey();
      const inbox = new Inbox(fakeRuns([notes, review]).runs);
      const view = new InboxViewState(inbox);
      const reopened = reopenItem(inbox, view, key);
      await inbox.refresh();

      expect(await reopened).toBe(true);
      const root = render(<InboxView inbox={inbox} view={view} />);
      await settled();
      expect(root.querySelector("section h2")?.textContent).toBe("Approve this reply?");
      expect(view.shownItem.key).toBe(key);
    });

    it("leaves the list showing when the kept item is gone", async () => {
      const key = await reviewKey();
      const inbox = new Inbox(fakeRuns([notes]).runs);
      const view = new InboxViewState(inbox);
      await inbox.refresh();

      expect(await reopenItem(inbox, view, key)).toBe(false);
      const root = render(<InboxView inbox={inbox} view={view} />);
      await settled();
      expect(root.querySelector("section h2")).toBeNull();
      expect(view.shownItem.key).toBeUndefined();
    });

    it("leaves the list showing when it fails to load", async () => {
      const key = await reviewKey();
      const fake = fakeRuns([notes, review]);
      fake.fail(new Error("fetch failed"));
      const inbox = new Inbox(fake.runs);
      const view = new InboxViewState(inbox);
      const reopened = reopenItem(inbox, view, key);
      await inbox.refresh();

      expect(await reopened).toBe(false);
    });

    it("stops listening and asks for nothing once its window stops", async () => {
      const key = await reviewKey();
      const inbox = new Inbox(fakeRuns([notes, review]).runs);
      const view = new InboxViewState(inbox);
      const stopping = new AbortController();
      const reopened = reopenItem(inbox, view, key, stopping.signal);
      stopping.abort();
      await inbox.refresh();

      expect(await reopened).toBe(false);
      expect(view.shownItem.key).toBeUndefined();
      expect(view.takeOpenRequest()).toBeUndefined();
    });
  });

  describe("InboxViewState.shownItem", () => {
    it("tells its watchers each item the page shows, once per change", async () => {
      const key = await reviewKey();
      const inbox = new Inbox(fakeRuns([notes, review]).runs);
      const view = new InboxViewState(inbox);
      await inbox.refresh();
      const watcher = vi.fn();
      view.shownItem.watch(watcher);
      render(<InboxView inbox={inbox} view={view} />);
      await settled();

      act(() => view.requestOpen(key));
      await settled();

      expect(watcher.mock.calls).toEqual([[key]]);
    });
  });
});
