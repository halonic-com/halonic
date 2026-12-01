// @vitest-environment jsdom

import type { AgentMessaging } from "@halonicjs/ports";
import { OpenExternalProvider } from "@halonicjs/studio-kit";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
});

const asked = new Date(2026, 10, 24, 10, 0);

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** A fake with the source "Paperclip · Acme" and one open yes/no question from Chief. */
function acme() {
  const messaging = new FakeAgentMessaging({ now: () => asked });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const chief = messaging.addAgent(source.id, { name: "Chief" });
  const item = messaging.addInboxItem(source.id, {
    question: "Paint the acme shed?",
    from: { kind: "agent", agent: chief.id, name: "Chief" },
  });
  return { messaging, item };
}

async function openFirstItem(messaging: AgentMessaging): Promise<HTMLElement> {
  const inbox = new Inbox(fakeRuns([]).runs);
  const root = render(
    <OpenExternalProvider openExternal={vi.fn(async () => {})}>
      <InboxView inbox={inbox} now={() => asked} agentMessaging={messaging} />
    </OpenExternalProvider>,
  );
  await settled();
  const cell = root.querySelector<HTMLElement>('[role="grid"] tr [role="gridcell"]');
  if (cell === null) throw new Error("no row");
  await click(cell);
  return root;
}

function button(root: HTMLElement, name: string): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((b) => b.textContent?.startsWith(name));
  if (found === undefined) throw new Error(`no button "${name}"`);
  return found;
}

async function click(target: HTMLElement) {
  await act(async () => {
    target.click();
  });
  await settled();
}

verifies("inbox.answer-refused", () => {
  describe("an answer the source refuses", () => {
    it("says to answer a bad-answer in Paperclip, with no Try again", async () => {
      const { messaging } = acme();
      const answer = vi
        .spyOn(messaging, "answer")
        .mockResolvedValueOnce({ outcome: "refused", reason: "bad-answer" });
      const root = await openFirstItem(messaging);

      await click(button(root, "Yes"));

      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        "Couldn't record your decision. Your answer doesn't fit this card, so answer it in Paperclip.",
      );
      expect(() => button(root, "Try again")).toThrow();
      expect(answer).toHaveBeenCalledTimes(1);
    });

    it("shows the failure line for not-found, and Try again sends the same answer", async () => {
      const { messaging, item } = acme();
      const answer = vi
        .spyOn(messaging, "answer")
        .mockResolvedValueOnce({ outcome: "refused", reason: "not-found" });
      const root = await openFirstItem(messaging);

      await click(button(root, "Yes"));

      expect(root.querySelector('[role="alert"]')?.textContent).toContain(
        "Couldn't record your decision.",
      );
      await click(button(root, "Try again"));
      expect(answer).toHaveBeenCalledTimes(2);
      expect(answer).toHaveBeenLastCalledWith(item.id, { kind: "option", option: "yes" });
    });
  });

  describe("an approve the shell couldn't confirm on this computer (HAL-22589)", () => {
    /** The shell's `unconfirmed` refusal as the agent host transport throws it. */
    function unconfirmed(reason: string): Error {
      return Object.assign(new Error("The shell refused the agent host call."), {
        kind: "unconfirmed",
        reason,
      });
    }

    it("says why with no key, offers no Try again, and still takes another answer", async () => {
      const { messaging, item } = acme();
      const answer = vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("no-key"));
      const root = await openFirstItem(messaging);

      await click(button(root, "Yes"));

      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        "Couldn't record your decision. Studio can't read its approval key from the system keychain, so it can't confirm approvals on this computer. Unlock the keychain, then close Studio and open it again. You can still choose another answer.",
      );
      expect(() => button(root, "Try again")).toThrow();
      await click(button(root, "No"));
      expect(answer).toHaveBeenLastCalledWith(item.id, { kind: "option", option: "no" });
    });

    it("names the lost-key fix when the agent host is set up with another key", async () => {
      const { messaging } = acme();
      vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("other-key"));
      const root = await openFirstItem(messaging);

      await click(button(root, "Yes"));

      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        "Couldn't record your decision. The agent host is set up with another computer's approval key, so Studio can't confirm approvals on this computer. Close Studio, delete approvals/confirmer-key.json in the Halonic profile folder, and open Studio again. You can still choose another answer.",
      );
      expect(() => button(root, "Try again")).toThrow();
    });
  });
});
