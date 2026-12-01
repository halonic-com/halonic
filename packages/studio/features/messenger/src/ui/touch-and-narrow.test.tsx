// @vitest-environment jsdom
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { button, polyfillModals } from "../test-support/modal.ts";
import { byText, chatMenu, openChat, openMessenger, press } from "../test-support/page.tsx";
import { unmountAll } from "../test-support/render.tsx";

beforeEach(polyfillModals);
afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Acme's Chief, Idle, who wrote last, and Mail triage. */
function acme() {
  const messaging = new FakeAgentMessaging();
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const chief = messaging.addConversation(messaging.addAgent(source.id, { name: "Chief" }).id);
  messaging.addMessage(chief.id, { body: "Shall I merge #12?" });
  const triage = messaging.addAgent(source.id, { name: "Mail triage" });
  messaging.addMessage(messaging.addConversation(triage.id).id, { body: "Sorted 14 messages." });
  return messaging;
}

/** A touch screen: `(pointer: coarse)` matches, every other query doesn't. */
function touchScreen() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("pointer: coarse"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const classesOf = (element: Element | null | undefined) => element?.className.split(" ") ?? [];

/** The kit's icon button on a touch screen: 40px, a 48px hit area, 48px on a phone. */
const touchSize = [
  "touch:size-control-lg",
  "touch:hit-touch",
  "phone:size-touch",
  "phone:*:size-5",
];

verifies("messenger.touch-and-narrow", () => {
  describe("on a touch screen", () => {
    it("gives Search chats and Find in this chat the kit's icon button touch size", async () => {
      const page = await openMessenger(acme());
      expect(classesOf(page.querySelector("nav [data-chat-search]"))).toEqual(
        expect.arrayContaining(touchSize),
      );
      await openChat(page, "Chief");
      expect(classesOf(page.querySelector("main header [data-find]"))).toEqual(
        expect.arrayContaining(touchSize),
      );
    });

    it("keeps each row's time and shows no Mark as read or unread, which ··· still has", async () => {
      touchScreen();
      const page = await openMessenger(acme());
      const rows = [...page.querySelectorAll("nav li[data-row-id]")];
      expect(rows.length).toBeGreaterThan(1);
      for (const row of rows) {
        expect(row.querySelectorAll("button")).toHaveLength(1);
      }

      await openChat(page, "Chief");
      await press(button("More actions for Chief", page.querySelector("main header") ?? page));
      expect(byText(page, "[role=menuitem]", "Mark as unread")).toBeDefined();
    });

    it("still shows the row's action with a fine pointer", async () => {
      const page = await openMessenger(acme());
      const chief = byText(page, "nav li", "Chief");
      if (chief === undefined) throw new Error("no row for Chief");
      expect(chief.querySelector('button[aria-label="Mark as read: Chief"]')).not.toBeNull();
    });
  });

  describe("in a narrow window", () => {
    it("leads Back to chats with a back chevron on the header picture's left edge", async () => {
      const page = await openMessenger(acme(), [], true);
      await openChat(page, "Chief");
      const back = byText(page, "main button", "Back to chats");
      const chevron = back?.querySelector("svg");

      expect(chevron).not.toBeNull();
      expect(classesOf(chevron?.closest("[data-back-chevron]"))).toContain("rotate-180");
      // The row's 4px, the button's 1px border, its 6px start padding with every pointer and the
      // chevron's 5px inset make the header's 16px; the button's box stays inside the panel, so its
      // focus ring and fill keep their left side (Noah's design check, HAL-22614).
      expect(classesOf(back?.parentElement)).toEqual(expect.arrayContaining(["ps-1", "*:ps-1.5!"]));
      expect(classesOf(back?.parentElement).some((name) => name.includes("-ms-"))).toBe(false);
    });
  });

  describe("a toast in a narrow window", () => {
    /** The 820 × 700 window of finding 6: the message box takes its bottom 112px, Send its right. */
    const windowBox = DOMRect.fromRect({ x: 0, y: 0, width: 820, height: 700 });
    const messageBox = DOMRect.fromRect({ x: 10, y: 588, width: 800, height: 112 });
    const sendBox = DOMRect.fromRect({ x: 744, y: 640, width: 52, height: 36 });

    it("shows 'You can pin up to 3 chats.' above the message box, clear of Send", async () => {
      const messaging = acme();
      const source = messaging.addSource({ label: "Paperclip · Acme" });
      for (const name of ["Kim", "Leo"]) {
        const agent = messaging.addAgent(source.id, { name });
        messaging.addMessage(messaging.addConversation(agent.id).id, { body: `${name} here.` });
      }
      const page = await openMessenger(messaging, [], true);
      for (const name of ["Chief", "Mail triage", "Kim"]) {
        await openChat(page, name);
        await chatMenu(page, name, "Pin chat");
        await press(byText(page, "main button", "Back to chats"));
      }
      await openChat(page, "Leo");
      const chatBox = page.querySelector("[data-chat-box]");
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this === page) return windowBox;
        return this === chatBox ? messageBox : new DOMRect();
      });
      await chatMenu(page, "Leo", "Pin chat");

      const region = page.querySelector<HTMLElement>('section[aria-label="Notifications"]');
      expect(region?.textContent).toContain("You can pin up to 3 chats.");
      const bottom = Number.parseFloat(region?.style.bottom ?? "");
      expect(bottom).toBe(windowBox.bottom - messageBox.top + 8);
      // The toast's lowest edge is 8px above the box, so it can't reach Send inside it.
      expect(windowBox.bottom - bottom).toBeLessThanOrEqual(sendBox.top);
    });
  });

  describe("the chat header's line", () => {
    it("never cuts the agent's state; the connection's names take the ellipsis", async () => {
      const page = await openMessenger(acme());
      await openChat(page, "Chief");
      const names = page.querySelector("main header [data-header-names]");
      const state = page.querySelector("main header [data-header-state]");

      expect(names?.textContent).toBe("Paperclip · Acme");
      expect(classesOf(names)).toEqual(expect.arrayContaining(["min-w-0", "truncate"]));
      expect(state?.textContent).toBe("Idle");
      expect(classesOf(state)).toContain("shrink-0");
    });

    it("shows only the state while the line has less room than a name and its ellipsis", async () => {
      const page = await openMessenger(acme());
      await openChat(page, "Chief");
      const line = page.querySelector("main header [data-header-names]")?.parentElement;
      const dot = page.querySelector("main header [data-header-dot]");

      expect(classesOf(line?.parentElement)).toContain("@container");
      expect(dot?.textContent).toBe(" · ");
      for (const hidden of [line?.querySelector("[data-header-names]"), dot]) {
        expect(classesOf(hidden)).toContain("@max-[90px]:hidden");
      }
    });

    it("sets the header's actions edge to edge on a phone, so the line keeps its room", async () => {
      const page = await openMessenger(acme());
      await openChat(page, "Chief");
      const actions = page.querySelector("main header [data-find]")?.parentElement;

      expect(classesOf(actions)).toEqual(expect.arrayContaining(["gap-4", "phone:gap-0"]));
    });
  });
});
