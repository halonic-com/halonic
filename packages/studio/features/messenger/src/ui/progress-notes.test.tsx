// @vitest-environment jsdom
import type { Conversation, Message, MessagingId, SendResult } from "@halonicjs/ports";
import type { AgentActivity } from "@halonicjs/studio-services";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  findInChat,
  openChat,
  openMessenger,
  press,
  settle,
  typeAndSend,
} from "../test-support/page.tsx";
import { unmountAll } from "../test-support/render.tsx";

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
});

/**
 * Acme's Chief, working on the board's "Is 0.3 ready?" from 9:00, with the front bot's two
 * progress notes as the Paperclip provider gives them from the `chat-notes` route: automatic and
 * plain text, in time order. Chief's run picked the question up at 9:00:30 (`readAt`), unless
 * `picked` is false: the run still waits in the queue.
 */
function acme(conversation: Partial<Conversation> = { agentWorking: true }, picked = true) {
  const clock = { now: new Date(2026, 10, 25, 9, 0) };
  const messaging = new FakeAgentMessaging({ now: () => clock.now });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const chief = messaging.addAgent(source.id, { name: "Chief", activity: "working" });
  const liam = messaging.addAgent(source.id, { name: "Liam" });
  const chat = messaging.addConversation(chief.id, conversation);
  messaging.addConversation(liam.id);
  const asked = messaging.addMessage(chat.id, { author: { kind: "me" }, body: "Is 0.3 ready?" });
  if (picked) pickedUp(messaging, asked.id, new Date(2026, 10, 25, 9, 0, 30));
  clock.now = new Date(2026, 10, 25, 9, 0, 45);
  note(messaging, chat.id, "On it. Checking the build.");
  clock.now = new Date(2026, 10, 25, 9, 1, 30);
  note(messaging, chat.id, "The build passed, so probably yes.");
  return { messaging, clock, source, chat };
}

function note(messaging: FakeAgentMessaging, chat: MessagingId, body: string): void {
  messaging.addMessage(chat, { body, automatic: true, plainText: true });
}

/** The source gives `message` the `readAt` time: a run of Chief's started on it. */
function pickedUp(messaging: FakeAgentMessaging, message: MessagingId, readAt: Date): void {
  const list = messaging.listMessages.bind(messaging);
  vi.spyOn(messaging, "listMessages").mockImplementation(async (...args) =>
    (await list(...args)).map(
      (each): Message => (each.id === message ? { ...each, readAt: readAt.toISOString() } : each),
    ),
  );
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

    it("doesn't show while Chief's run waits in the queue, though the receipt landed", async () => {
      const { messaging } = acme({ agentWorking: false }, false);
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      expect(notes(page)).toHaveLength(2);
      expect(stoppedLine(page)).toBeUndefined();
    });

    it("doesn't show while the board searches the chat", async () => {
      const { messaging } = acme({ agentWorking: false });
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      expect(stoppedLine(page)).toContain("Chief stopped before answering");
      await findInChat(page, "ready");
      expect(stoppedLine(page)).toBeUndefined();
    });

    it("doesn't show while a message of the board's is on its way", async () => {
      const { messaging } = acme({ agentWorking: false });
      const send = messaging.send.bind(messaging);
      let land = () => undefined as unknown;
      vi.spyOn(messaging, "send").mockImplementation(
        (...args) => new Promise<SendResult>((done) => (land = () => done(send(...args)))),
      );
      const page = await openMessenger(messaging, [], false, noon);
      const box = await openChat(page, "Chief");
      expect(stoppedLine(page)).toContain("Chief stopped before answering");
      await typeAndSend(box, "Still there?");
      expect(page.querySelector("[data-pending]")).not.toBeNull();
      expect(stoppedLine(page)).toBeUndefined();
      await act(async () => void land());
      await settle();
    });

    it("doesn't show while Chief's source is offline", async () => {
      const { messaging, source } = acme({ agentWorking: false });
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      expect(stoppedLine(page)).toContain("Chief stopped before answering");
      await act(async () => messaging.goOffline(source.id));
      await settle();
      expect(stoppedLine(page)).toBeUndefined();
    });

    it("offers Show activity while the activity panel is closed", async () => {
      const { messaging } = acme({ agentWorking: false });
      const activity: AgentActivity = {
        runs: vi.fn(async () => []),
        pullRequests: vi.fn(async () => []),
      };
      const page = await openMessenger(messaging, [], false, noon, activity);
      await openChat(page, "Chief");
      await press(page.querySelector('aside button[aria-label="Close activity"]'));
      const show = page.querySelector<HTMLElement>("main [data-stopped] button");
      expect(show?.textContent).toBe("Show activity");
      await press(show);
      // The panel is open again, so the line no longer offers it.
      expect(page.querySelector('aside button[aria-label="Close activity"]')).not.toBeNull();
      expect(page.querySelector("main [data-stopped] button")).toBeNull();
      localStorage.clear();
    });

    it("keeps the board at the end seeing the line when it comes back with the source", async () => {
      const { messaging, source } = acme({ agentWorking: false });
      const page = await openMessenger(messaging, [], false, noon);
      await openChat(page, "Chief");
      await act(async () => messaging.goOffline(source.id));
      await settle();
      const box = page.querySelector("main ol")?.parentElement;
      if (!(box instanceof HTMLElement)) throw new Error("no transcript");
      Object.defineProperty(box, "scrollHeight", { configurable: true, value: 900 });
      box.scrollTo = vi.fn();

      await act(async () => messaging.goOnline(source.id));
      await settle();
      expect(stoppedLine(page)).toContain("Chief stopped before answering");
      expect(box.scrollTo).toHaveBeenLastCalledWith({ top: 900, behavior: "auto" });
    });
  });
});
