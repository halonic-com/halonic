// @vitest-environment jsdom
import type { Conversation, MessagingId } from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openChat, openMessenger, settle } from "../test-support/page.tsx";
import { unmountAll } from "../test-support/render.tsx";

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
});

/**
 * Acme's Chief, working on the board's "Is 0.3 ready?" from 9:00, with the front bot's two
 * progress notes as the Paperclip provider gives them from the `chat-notes` route: automatic and
 * plain text, in time order.
 */
function acme(conversation: Partial<Conversation> = { agentWorking: true }) {
  const clock = { now: new Date(2026, 10, 25, 9, 0) };
  const messaging = new FakeAgentMessaging({ now: () => clock.now });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const chief = messaging.addAgent(source.id, { name: "Chief", activity: "working" });
  const liam = messaging.addAgent(source.id, { name: "Liam" });
  const chat = messaging.addConversation(chief.id, conversation);
  messaging.addConversation(liam.id);
  messaging.addMessage(chat.id, { author: { kind: "me" }, body: "Is 0.3 ready?" });
  clock.now = new Date(2026, 10, 25, 9, 0, 45);
  note(messaging, chat.id, "On it. Checking the build.");
  clock.now = new Date(2026, 10, 25, 9, 1, 30);
  note(messaging, chat.id, "The build passed, so probably yes.");
  return { messaging, clock, source, chat };
}

function note(messaging: FakeAgentMessaging, chat: MessagingId, body: string): void {
  messaging.addMessage(chat, { body, automatic: true, plainText: true });
}

const noon = () => new Date(2026, 10, 25, 12, 0);

/** From now on the source reads the chat with `patch`, and says it changed. */
async function sourceSays(
  messaging: FakeAgentMessaging,
  source: MessagingId,
  chat: MessagingId,
  patch: Partial<Conversation>,
): Promise<void> {
  const list = messaging.listConversations.bind(messaging);
  vi.spyOn(messaging, "listConversations").mockImplementation(async () =>
    (await list()).map((each) => (each.id === chat ? { ...each, ...patch } : each)),
  );
  await act(async () => messaging.goOnline(source));
  await settle();
}

function row(page: HTMLElement, name: string): HTMLElement | undefined {
  return [...page.querySelectorAll<HTMLElement>("nav li button")].find((each) =>
    each.textContent?.startsWith(`${name[0]}${name}`),
  );
}

function notes(page: HTMLElement): readonly (string | undefined)[] {
  return [...page.querySelectorAll("main ol > li[data-automatic] [data-bubble]")].map(
    (each) => each.textContent?.replace(/^Written automatically[^:]*: /, "") ?? undefined,
  );
}

function stoppedLine(page: HTMLElement): string | null | undefined {
  return page.querySelector("main [data-stopped]")?.textContent;
}

function typingLine(page: HTMLElement): string | null | undefined {
  return page.querySelector("main [data-typing]")?.textContent;
}

verifies("messenger.automatic-notes", () => {
  describe("the front bot's progress notes", () => {
    it("show as marked bubbles from Chief, in order, with the working line still under them", async () => {
      const { messaging } = acme();
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      expect(notes(page)).toEqual([
        "On it. Checking the build.",
        "The build passed, so probably yes.",
      ]);
      const marked = page.querySelectorAll("main ol > li[data-automatic] [data-automatic-mark]");
      expect(marked).toHaveLength(2);
      expect(typingLine(page)).toContain("Chief is typing…");
    });

    it("change neither the row's preview nor its unread dot", async () => {
      const { messaging, clock, chat } = acme();
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Liam");
      const before = row(page, "Chief")?.textContent;
      expect(before).toBe("CChief09:00You: Is 0.3 ready?");

      clock.now = new Date(2026, 10, 25, 9, 2, 15);
      await act(async () => note(messaging, chat.id, "Double-checking the installer."));
      await settle();
      expect(row(page, "Chief")?.textContent).toBe(before);
      expect(row(page, "Chief")?.querySelector("[data-unread]")).toBeNull();
    });
  });
});

verifies("messenger.stopped-before-answering", () => {
  describe("a run that ends without an answer", () => {
    it("keeps the notes and says Chief stopped before answering", async () => {
      const { messaging, source, chat } = acme();
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      expect(stoppedLine(page)).toBeUndefined();

      await sourceSays(messaging, source.id, chat.id, { agentWorking: false });
      expect(notes(page)).toHaveLength(2);
      expect(typingLine(page)).toBeUndefined();
      expect(stoppedLine(page)).toContain("Chief stopped before answering");
    });

    it("goes away once Chief answers", async () => {
      const { messaging, clock, chat } = acme({ agentWorking: false });
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      expect(stoppedLine(page)).toContain("Chief stopped before answering");

      clock.now = new Date(2026, 10, 25, 9, 4);
      await act(async () => {
        messaging.addMessage(chat.id, { body: "Confirmed: 0.3 is ready." });
      });
      await settle();
      expect(stoppedLine(page)).toBeUndefined();
    });

    it("doesn't show without a note after the person's message, or when the source can't tell", async () => {
      const clock = { now: new Date(2026, 10, 25, 9, 0) };
      const messaging = new FakeAgentMessaging({ now: () => clock.now });
      const source = messaging.addSource({ label: "Paperclip · Acme" });
      const chief = messaging.addAgent(source.id, { name: "Chief" });
      const quiet = messaging.addConversation(chief.id, { agentWorking: false });
      messaging.addMessage(quiet.id, { author: { kind: "me" }, body: "Thanks" });
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      expect(stoppedLine(page)).toBeUndefined();
      unmountAll();

      const unknown = acme({});
      const other = await openMessenger(unknown.messaging, [], false, noon);
      await openChat(other, "Chief");
      expect(stoppedLine(other)).toBeUndefined();
    });
  });
});
