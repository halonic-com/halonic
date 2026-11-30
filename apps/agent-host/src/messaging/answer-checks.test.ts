import type { AgentMessaging, InboxItem } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { type CheckedMessaging, checkAnswer } from "./answer-checks.ts";
import { risky } from "./risky-answer.test-helper.ts";

/** A normal card that takes a reply, with invented `acme` data. */
const card: InboxItem = {
  id: "card-1",
  source: "paperclip:acme",
  from: { kind: "agent", agent: "paperclip:acme:agent:ada", name: "Ada" },
  question: "Which colour for the acme logo?",
  options: [],
  attachments: [],
  createdAt: "2026-11-30T13:00:00.000Z",
  state: { kind: "open" },
};

/** A workspace's messaging that lists only `item`, and reads it fresh as it is. */
function listing(item: InboxItem): CheckedMessaging {
  const messaging: Pick<AgentMessaging, "listInboxItems"> = { listInboxItems: async () => [item] };
  return { messaging: messaging as AgentMessaging, freshInboxItem: async () => item };
}

const badAnswer = { kind: "refused", result: { outcome: "refused", reason: "bad-answer" } };

verifies("agent-host.answer-fits-item", () => {
  describe("checkAnswer", () => {
    // Studio and the phone keep Reply off while the box is empty; the host refuses one anyway
    // (HAL-22322).
    it.each(["", "   ", "\n\t"])("refuses a reply with no text, here %j", async (text) => {
      const checked = await checkAnswer(listing(card), card.id, { kind: "reply", text }, false);

      expect(checked).toEqual(badAnswer);
    });

    it("lets a reply with text through", async () => {
      const reply = { kind: "reply", text: "Blue" } as const;

      const checked = await checkAnswer(listing(card), card.id, reply, false);

      expect(checked).toEqual({ kind: "go", item: card });
    });

    // The whole port check, not only a trim of replies: without it this answer reached the
    // shell's dialog as 409 `needs_confirmation`.
    it("refuses the `answers` to a risky approval that asks no questions", async () => {
      const approval = risky("approval-1", "Raise the acme budget?");
      const answers = {
        kind: "answers",
        answers: [{ question: "repo", options: ["mono"] }],
      } as const;

      const checked = await checkAnswer(listing(approval), approval.id, answers, false);

      expect(checked).toEqual(badAnswer);
    });
  });
});
