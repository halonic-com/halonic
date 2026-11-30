import type { AgentMessaging, InboxItem } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { type CheckedMessaging, checkAnswer } from "./answer-checks.ts";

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

/** A workspace's messaging that lists only the card. */
const listing: Pick<AgentMessaging, "listInboxItems"> = { listInboxItems: async () => [card] };
const messaging: CheckedMessaging = {
  messaging: listing as AgentMessaging,
  freshInboxItem: async () => card,
};

verifies("agent-host.messaging-answer-route", () => {
  describe("checkAnswer", () => {
    // Studio and the phone keep Reply off while the box is empty; the host refuses one anyway (HAL-22322).
    it.each(["", "   ", "\n\t"])("refuses a reply with no text, here %j", async (text) => {
      const checked = await checkAnswer(messaging, card.id, { kind: "reply", text }, false);

      expect(checked).toEqual({
        kind: "refused",
        result: { outcome: "refused", reason: "bad-answer" },
      });
    });

    it("lets a reply with text through", async () => {
      const checked = await checkAnswer(messaging, card.id, { kind: "reply", text: "Blue" }, false);

      expect(checked).toEqual({ kind: "go", item: card });
    });
  });
});
