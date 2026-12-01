import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { type Conversation, type InboxItem, type Message, openAsksOf } from "./index.ts";

const channel: Conversation = {
  id: "acme:chat:1",
  source: "acme",
  agent: "acme:ada",
  members: ["acme:ada", "acme:bo"],
  title: "Launch",
  updatedAt: "2026-11-25T10:00:00Z",
  waitingForMe: false,
};

const asked: Message = {
  id: "acme:message:1",
  conversation: channel.id,
  author: { kind: "me" },
  body: "Can you deploy it?",
  attachments: [],
  sentAt: "2026-11-25T10:00:00Z",
  work: [
    { agent: "acme:ada", state: "asks-you", work: "acme:work:1", since: "2026-11-25T10:01:00Z" },
    { agent: "acme:bo", state: "working", work: "acme:work:2", since: "2026-11-25T10:01:00Z" },
  ],
};

const item = (id: string, work: string, extra: Partial<InboxItem> = {}): InboxItem => ({
  id,
  source: "acme",
  from: { kind: "agent", agent: "acme:ada", name: "Ada" },
  question: "Which hostname?",
  options: [],
  attachments: [],
  work,
  createdAt: "2026-11-25T10:02:00Z",
  state: { kind: "open" },
  ...extra,
});

verifies("ports.agent-messaging-open-asks", () => {
  describe("openAsksOf", () => {
    it("lists a work line that asks the person with its open item", () => {
      const asks = openAsksOf([channel], [asked], [item("acme:item:1", "acme:work:1")]);

      expect(asks).toEqual([
        {
          conversation: channel.id,
          source: "acme",
          agent: "acme:ada",
          item: "acme:item:1",
          askedAt: "2026-11-25T10:02:00Z",
        },
      ]);
    });

    it("lists no ask for an answered item, nor for a work line that doesn't ask", () => {
      const answered = item("acme:item:1", "acme:work:1", {
        state: {
          kind: "answered",
          by: { kind: "me" },
          answer: { kind: "reply", text: "acme.example" },
          answeredAt: "2026-11-25T10:03:00Z",
        },
      });

      const asks = openAsksOf([channel], [asked], [answered, item("acme:item:2", "acme:work:2")]);

      expect(asks).toEqual([]);
    });

    it("lists no ask for an item of another source, or a conversation it wasn't given", () => {
      const elsewhere = item("other:item:1", "acme:work:1", { source: "other" });

      expect(openAsksOf([channel], [asked], [elsewhere])).toEqual([]);
      expect(openAsksOf([], [asked], [item("acme:item:1", "acme:work:1")])).toEqual([]);
    });

    it("lists the oldest item first", () => {
      const second: Message = {
        ...asked,
        id: "acme:message:2",
        work: [{ agent: "acme:bo", state: "asks-you", work: "acme:work:3", since: asked.sentAt }],
      };
      const newer = item("acme:item:1", "acme:work:1", { createdAt: "2026-11-25T10:05:00Z" });
      const older = item("acme:item:3", "acme:work:3", { createdAt: "2026-11-25T10:04:00Z" });

      const asks = openAsksOf([channel], [asked, second], [newer, older]);

      expect(asks.map((ask) => ask.item)).toEqual(["acme:item:3", "acme:item:1"]);
    });
  });
});
