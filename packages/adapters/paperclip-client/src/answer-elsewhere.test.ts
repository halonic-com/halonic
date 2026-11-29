import type { InboxAnswer } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { beforeEach, describe, expect, it } from "vitest";
import { acmeData, agentBo, plainTask } from "./acme-data.test-helper.ts";
import { cardId, connect, FakePaperclip, sourceId } from "./fake-paperclip.test-helper.ts";

const connectionCard = "f0000000-0000-4000-8000-0000000000c1";

/** An invented pending Acme card that asks the person to connect Acme's Drive in Paperclip. */
const connectionIntent = {
  id: connectionCard,
  kind: "connection_intent",
  status: "pending",
  createdByAgentId: agentBo,
  title: "Connect Acme's Drive",
  payload: { version: 1, prompt: "Connect Drive so I can read the brief." },
  createdAt: "2026-11-26T09:00:00.000Z",
};

/** One answer of each kind a person can give. */
const answers: readonly [string, InboxAnswer][] = [
  ["an option", { kind: "option", option: "accept" }],
  ["a reply", { kind: "reply", text: "Done" }],
  ["an answers answer", { kind: "answers", answers: [] }],
];

let paperclip: FakePaperclip;

beforeEach(() => {
  paperclip = new FakePaperclip().serveAcme().on("GET", `/api/issues/${plainTask}/interactions`, {
    body: [...acmeData().cards, connectionIntent],
  });
});

verifies("ports.agent-messaging-answer-elsewhere", () => {
  describe("an answer to an item answered in Paperclip", () => {
    it.each(answers)(
      "refuses %s to a task item with bad-answer, sending nothing",
      async (_, answer) => {
        const messaging = connect(paperclip, { offline: false });
        const result = await messaging.answer(`${sourceId}:task:${plainTask}`, answer);
        expect(result).toEqual({ outcome: "refused", reason: "bad-answer" });
        expect(paperclip.seen).toEqual([]);
      },
    );

    it.each(answers)(
      "refuses %s to a mention with bad-answer, sending nothing",
      async (_, answer) => {
        const messaging = connect(paperclip, { offline: false });
        const result = await messaging.answer(`${sourceId}:comment:${plainTask}:c-1`, answer);
        expect(result).toEqual({ outcome: "refused", reason: "bad-answer" });
        expect(paperclip.seen).toEqual([]);
      },
    );

    it.each(answers)(
      "refuses %s to a listed connection card with bad-answer, before any request",
      async (_, answer) => {
        const messaging = connect(paperclip, { offline: false });
        const listed = await messaging.listInboxItems();
        const item = cardId(plainTask, connectionCard);
        expect(listed.find((candidate) => candidate.id === item)?.answerElsewhere).toBeDefined();
        const before = paperclip.seen.length;

        const result = await messaging.answer(item, answer);
        expect(result).toEqual({ outcome: "refused", reason: "bad-answer" });
        expect(paperclip.seen.length).toBe(before);
      },
    );

    it("refuses an answer to a connection card it hasn't listed with bad-answer, writing nothing", async () => {
      const messaging = connect(paperclip, { offline: false });
      const result = await messaging.answer(cardId(plainTask, connectionCard), {
        kind: "option",
        option: "accept",
      });
      expect(result).toEqual({ outcome: "refused", reason: "bad-answer" });
      expect(paperclip.seen.filter((request) => request.method !== "GET")).toEqual([]);
    });

    it("refuses an answer to a connection card on a plain http connection with bad-answer, writing nothing", async () => {
      paperclip.address = "http://localhost:3100";
      const messaging = connect(paperclip, { offline: false });
      await messaging.listInboxItems();
      const result = await messaging.answer(cardId(plainTask, connectionCard), {
        kind: "reply",
        text: "Done",
      });
      expect(result).toEqual({ outcome: "refused", reason: "bad-answer" });
      expect(paperclip.seen.filter((request) => request.method !== "GET")).toEqual([]);
    });
  });
});
