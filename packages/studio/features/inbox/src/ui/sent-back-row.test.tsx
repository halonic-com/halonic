// @vitest-environment jsdom

import type { InboxItem } from "@halonicjs/ports";
import { settleHoldMs } from "@halonicjs/studio-kit/settle";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";
import { waitingOnLine } from "./sent-back-row.tsx";

afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

// Local times, so the test reads the same in every time zone. Tue 24 Nov 2026.
const asked = new Date(2026, 10, 24, 10, 0);
const liam = { kind: "person", name: "Liam" } as const;
const changes = { kind: "option", option: "request-changes", note: "Lower the budget" } as const;

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Skips the hold of a row that ended (`inbox.final-state`), so it has gone if it was going. */
async function afterTheHold(): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(settleHoldMs);
  });
  await settled();
}

/** Chief's approval and Ravi's question, both open, in the Inbox. */
async function inboxWithApproval() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  const messaging = new FakeAgentMessaging({ now: () => asked });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const chief = messaging.addAgent(source.id, { name: "Chief" });
  const ravi = messaging.addAgent(source.id, { name: "Ravi" });
  const approval = messaging.addInboxItem(source.id, {
    question: "Strategy approval",
    kind: "approval",
    from: { kind: "agent", agent: chief.id, name: "Chief" },
    options: [
      { id: "approve", label: "Approve" },
      { id: "reject", label: "Reject" },
      { id: "request-changes", label: "Request changes", noteRequired: true },
    ],
  });
  messaging.addInboxItem(source.id, {
    question: "Merge the fix?",
    from: { kind: "agent", agent: ravi.id, name: "Ravi" },
  });
  const root = render(
    <InboxView inbox={new Inbox(fakeRuns([]).runs)} now={() => asked} agentMessaging={messaging} />,
  );
  await settled();
  const elsewhere = async (state: InboxItem["state"]) => {
    await act(async () => messaging.settleElsewhere(approval.id, state));
    await settled();
  };
  const sendBack = () =>
    elsewhere({
      kind: "answered",
      by: liam,
      answer: changes,
      answeredAt: asked.toISOString(),
      sentBack: true,
    });
  return { messaging, approval, root, elsewhere, sendBack };
}

function rowOf(root: HTMLElement, title: string): HTMLTableRowElement | undefined {
  const all = [...root.querySelectorAll<HTMLTableRowElement>('[role="grid"] tr')];
  return all.find((row) => row.textContent?.includes(title));
}

function rowTitles(root: HTMLElement): string[] {
  const all = [...root.querySelectorAll<HTMLTableRowElement>('[role="grid"] tr')];
  return all.map((row) => (row.textContent?.includes("Strategy") ? "approval" : "question"));
}

function buttons(root: HTMLElement): string[] {
  return [...root.querySelectorAll("button")].map((each) => each.textContent ?? "");
}

verifies("inbox.sent-back-row", () => {
  describe("an approval sent back with Request changes", () => {
    it("keeps its row where it was, out of the count, saying who it waits on", async () => {
      const { root, sendBack } = await inboxWithApproval();
      const before = rowTitles(root);
      expect(root.textContent).toContain("2 waiting");

      await sendBack();
      await afterTheHold();

      const row = rowOf(root, "Strategy approval");
      expect(rowTitles(root)).toEqual(before);
      expect(row?.textContent).toContain("Waiting on Chief");
      expect(row?.querySelector('[data-part="wait-time"]')).toBeNull();
      expect(root.textContent).toContain("1 waiting");
      expect(root.textContent).not.toContain("2 waiting");
    });

    it("opens its card answered, with none of its options", async () => {
      const { root, sendBack } = await inboxWithApproval();
      await sendBack();
      await afterTheHold();

      const cell = rowOf(root, "Strategy approval")?.querySelector<HTMLElement>(
        '[role="gridcell"]',
      );
      await act(async () => cell?.click());
      await settled();

      expect(root.textContent).toContain("Answered by Liam");
      expect(buttons(root)).not.toContain("Approve");
      expect(buttons(root)).not.toContain("Reject");
      expect(buttons(root)).not.toContain("Request changes");
    });

    it("waits and counts again once its asker puts it again", async () => {
      const { root, sendBack, elsewhere } = await inboxWithApproval();
      await sendBack();
      await afterTheHold();

      await elsewhere({ kind: "open" });

      const row = rowOf(root, "Strategy approval");
      expect(row?.textContent).not.toContain("Waiting on Chief");
      expect(row?.querySelector('[data-part="wait-time"]')).not.toBeNull();
      expect(root.textContent).toContain("2 waiting");
    });

    it("shows its final state and goes once it ends", async () => {
      const { root, messaging, approval, sendBack } = await inboxWithApproval();
      await sendBack();
      await afterTheHold();

      await act(async () =>
        messaging.answerElsewhere(approval.id, liam, { kind: "option", option: "approve" }),
      );
      await settled();
      expect(rowOf(root, "Strategy approval")?.textContent).toContain("Approved by Liam");
      await afterTheHold();

      expect(rowOf(root, "Strategy approval")).toBeUndefined();
    });

    it("lets a row go that was answered with the same option but isn't marked sent back", async () => {
      const { root, elsewhere } = await inboxWithApproval();

      await elsewhere({
        kind: "answered",
        by: liam,
        answer: changes,
        answeredAt: asked.toISOString(),
      });
      await afterTheHold();

      expect(rowOf(root, "Strategy approval")).toBeUndefined();
    });
  });

  describe("the row's line", () => {
    it("names whoever asked, or the agent when the source names no one", () => {
      expect(waitingOnLine({ kind: "agent", agent: "a-1", name: "Ada" })).toBe("Waiting on Ada");
      expect(waitingOnLine({ kind: "person", name: "Liam" })).toBe("Waiting on Liam");
      expect(waitingOnLine({ kind: "agent", agent: "a-1", name: "" })).toBe("Waiting on the agent");
      expect(waitingOnLine({ kind: "me" })).toBe("Waiting on the agent");
    });
  });
});
