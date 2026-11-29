import { answerFitsItem, inboxItemFits } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { agentBo, plainTask } from "./acme-data.test-helper.ts";
import { cardAnswerRequest, cardToItem } from "./cards.ts";
import { PaperclipIds } from "./ids.ts";
import type { MapContext } from "./map.ts";

const context: MapContext = {
  ids: new PaperclipIds("acme"),
  agentNames: new Map(),
  origin: "https://paperclip.acme.test",
};

/** An invented pending "connect an app" card, as Paperclip makes one for an agent's request. */
function connectionCard(payload: object) {
  return {
    id: "f-connect",
    kind: "connection_intent",
    status: "pending",
    createdByAgentId: agentBo,
    payload: { version: 1, ...payload },
    createdAt: "2026-11-29T09:00:00.000Z",
  };
}

verifies("paperclip-client.connection-cards", () => {
  describe("a card that asks to connect an app", () => {
    it("says who asks to connect which app, with no options", () => {
      const item = cardToItem(
        context,
        plainTask,
        connectionCard({ requestingAgentName: "Acme Clicky", serviceName: "GitHub" }),
      );

      expect(item?.question).toBe("Acme Clicky asks to connect GitHub");
      expect(item?.options).toEqual([]);
      expect(item?.questions).toBeUndefined();
    });

    it("is answered in Paperclip, so no answer fits it, with or without a page", () => {
      const item = cardToItem(context, plainTask, connectionCard({ serviceName: "GitHub" }));

      expect(item?.answerElsewhere).toEqual({ site: "Paperclip" });
      expect(item !== undefined && inboxItemFits(item)).toBe(true);
      expect(item !== undefined && answerFitsItem(item, { kind: "reply", text: "Yes" })).toBe(
        false,
      );
    });

    it("keeps each name on one line", () => {
      const item = cardToItem(
        context,
        plainTask,
        connectionCard({ requestingAgentName: "Acme\n\n# Clicky", serviceName: " Git\nHub " }),
      );

      expect(item?.question).toBe("Acme # Clicky asks to connect Git Hub");
    });

    it("says an agent and an app when the card names neither", () => {
      const item = cardToItem(context, plainTask, connectionCard({}));

      expect(item?.question).toBe("An agent asks to connect an app");
    });

    it("sends nothing for a reply or an option", () => {
      const card = connectionCard({ requestingAgentName: "Acme Clicky", serviceName: "GitHub" });

      expect(cardAnswerRequest(card, { kind: "reply", text: "Yes" })).toBeUndefined();
      expect(cardAnswerRequest(card, { kind: "option", option: "accept" })).toBeUndefined();
    });
  });
});
