// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { answerState } from "../ask-answer.ts";
import { ask, openBox, pressKey, textBox, typeIn } from "../test-support/box-page.tsx";
import { agent, chat, FakeMessenger, message, offline } from "../test-support/fake-messenger.ts";
import { unmountAll } from "../test-support/render.tsx";

const chief = agent("Chief");
const liam = agent("Liam");
const lost =
  "Lost the connection to Paperclip · Acme. The answer will still show up in your chat with Chief.";

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
});

verifies("quick-ask.offline", () => {
  describe("the hint row", () => {
    it("says the picked agent's source is offline with a still amber dot, and still takes typing and Ask", async () => {
      const messenger = new FakeMessenger([offline(chat(chief))]);
      messenger.refuse = "offline";
      const { page } = await openBox(messenger);
      const hint = page.querySelector("footer [data-source-offline]");

      expect(hint?.textContent).toBe("Paperclip · Acme is offline");
      expect(hint?.className).toContain("ms-auto");
      expect(hint?.querySelector(".bg-warning")?.getAttribute("aria-hidden")).toBe("true");
      expect(hint?.querySelector(".bg-warning")?.className).not.toContain("animate");
      await typeIn(textBox(page), "Where are we?");
      expect(page.querySelector('button[aria-label="Ask"]')?.className).toContain("bg-primary");
      await pressKey(textBox(page), "Enter");
      expect(page.textContent).toContain("Not sent · Try again");
    });

    it("says nothing about the source while it is online", async () => {
      const { page } = await openBox(new FakeMessenger([chat(chief)]));

      expect(page.querySelector("[data-source-offline]")).toBeNull();
      expect(page.textContent).not.toContain("is offline");
    });
  });

  describe("the picker", () => {
    it("shows Offline in amber for an agent whose source isn't online, and still picks it", async () => {
      const { page } = await openBox(
        new FakeMessenger([chat({ ...chief, activity: "working" }), offline(chat(liam))]),
      );
      await pressKey(textBox(page), "Tab");
      const rows = [...page.querySelectorAll('[role="option"]')];
      const liamRow = rows.find((row) => row.textContent?.includes("Liam"));
      const chiefRow = rows.find((row) => row.textContent?.includes("Chief"));

      expect(liamRow?.querySelector(".text-warning")?.textContent).toBe("Offline");
      expect(liamRow?.textContent).not.toContain("Idle");
      expect(chiefRow?.textContent).toContain("Working");
      expect(chiefRow?.querySelector(".text-warning")).toBeNull();
      await pressKey(page.querySelector("[data-agent-picker] input"), "ArrowDown");
      await pressKey(page.querySelector("[data-agent-picker] input"), "Enter");
      expect(textBox(page).placeholder).toBe("Ask Liam anything");
      expect(page.querySelector("[data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );
    });
  });

  describe("while the agent works", () => {
    it("gives the working line way to the lost connection, and brings it back once the source is online", async () => {
      const working = chat({ ...chief, activity: "working" });
      const messenger = new FakeMessenger([working]);
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");
      expect(page.querySelector("[data-working]")?.textContent).toBe("Chief is working");

      messenger.chats = [offline(working)];
      await act(async () => messenger.change("acme"));
      const line = page.querySelector("[data-lost-connection]");
      expect(page.querySelector("[data-working]")).toBeNull();
      expect(line?.textContent).toBe(lost);
      expect(line?.querySelector(".bg-warning")?.getAttribute("aria-hidden")).toBe("true");

      messenger.chats = [working];
      await act(async () => messenger.change("acme"));
      expect(page.querySelector("[data-lost-connection]")).toBeNull();
      expect(page.querySelector("[data-working]")?.textContent).toBe("Chief is working");
    });

    it("still shows an answer read before the source went offline", () => {
      const row = offline(chat(chief));
      const reply = message(row.conversation.id, "With the board.", "2026-11-25T13:41:00Z", chief);
      const facts = { agent: chief, cards: [], sentAt: "2026-11-25T13:40:00Z", source: row.source };

      expect(answerState({ ...facts, messages: [reply] })).toEqual({
        kind: "answer",
        messages: [reply],
      });
      expect(answerState({ ...facts, messages: [] })).toEqual({
        kind: "offline",
        source: "Paperclip · Acme",
      });
    });
  });
});
