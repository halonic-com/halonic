// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AskMemory, memoryStorage } from "../ask-memory.ts";
import {
  ask,
  byText,
  FakeClipboard,
  openBox,
  press,
  pressKey,
  settle,
  textBox,
  typeIn,
} from "../test-support/box-page.tsx";
import { agent, chat, FakeMessenger, Held } from "../test-support/fake-messenger.ts";
import { unmountAll } from "../test-support/render.tsx";

const chief = agent("Chief");
const liam = agent("Liam");

afterEach(() => {
  unmountAll();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A Messenger whose chats are still on their way when the box opens. */
function slowMessenger(): { messenger: FakeMessenger; read: Held } {
  const messenger = new FakeMessenger([chat(chief), chat(liam)]);
  const read = new Held();
  messenger.rowsHeld = read;
  return { messenger, read };
}

/** Moves the fake clock on, and lets what it started land. */
async function wait(ms: number): Promise<void> {
  await act(async () => vi.advanceTimersByTime(ms));
  await settle();
}

/** Asks Chief a question, and Chief answers it. */
async function answered(page: HTMLElement, messenger: FakeMessenger): Promise<void> {
  await ask(page, "Where are we?");
  messenger.reply(chief, "With the board.", "2026-11-25T13:41:00.000Z");
  await act(async () => messenger.change("acme"));
}

/** The live regions on the page that say `words`, as a screen reader would hear them. */
function statusesSaying(page: HTMLElement, words: string): Element[] {
  return [...page.querySelectorAll('[role="status"]')].filter(
    (status) => status.textContent === words,
  );
}

verifies("quick-ask.box-states", () => {
  describe("opening", () => {
    it("shows the row at once, takes typing, and draws the skeleton, read out as Loading your agents, only after 300 ms", async () => {
      vi.useFakeTimers();
      const { messenger, read } = slowMessenger();
      const { page } = await openBox(messenger);
      const skeleton = page.querySelector("[data-agent-skeleton]");

      expect(textBox(page).placeholder).toBe("Ask an agent");
      expect(document.activeElement).toBe(textBox(page));
      expect(page.querySelector("button[aria-haspopup]")).toBeNull();
      expect(skeleton?.className).toContain("invisible");
      expect(page.querySelector('[role="status"]')?.textContent).toBe("");
      await wait(300);
      expect(skeleton?.className).not.toContain("invisible");
      expect(page.querySelector('[role="status"]')?.textContent).toBe("Loading your agents");

      await typeIn(textBox(page), "Where are we?");
      expect(textBox(page).value).toBe("Where are we?");
      // Ask stays quiet with text in the box, since it can't send until the agents arrive.
      expect(page.querySelector('button[aria-label="Ask"]')?.className).not.toContain("bg-primary");
      await press(page.querySelector('button[aria-label="Ask"]'));
      await pressKey(textBox(page), "Enter");
      expect(messenger.messagesOf.size).toBe(0);

      await act(async () => read.release());
      await settle();
      expect(textBox(page).placeholder).toBe("Ask Chief anything");
      expect(textBox(page).value).toBe("Where are we?");
      expect(page.querySelector("[data-agent-skeleton]")).toBeNull();
      expect(page.querySelector('button[aria-label="Ask Chief. Change agent."]')).not.toBeNull();
      expect(page.querySelector('button[aria-label="Ask"]')?.className).toContain("bg-primary");
    });

    it("draws the chip's outline before the text box from the first frame, with the circle and a name bar inside", async () => {
      vi.useFakeTimers();
      const { messenger } = slowMessenger();
      const { page } = await openBox(messenger);
      // Drawn before the text box by `order-first`, but after it in the page, so the focus starts there.
      const slot = textBox(page).nextElementSibling;
      const classes = slot?.className.split(" ") ?? [];

      expect(slot?.tagName).toBe("SPAN");
      expect(classes).toEqual(
        expect.arrayContaining(["order-first", "mt-0.5", "h-8", "rounded-full", "border"]),
      );
      expect(classes).not.toContain("hover:bg-surface-muted");
      const skeleton = slot?.querySelector("[data-agent-skeleton]");
      // Without it, a missing skeleton gives `undefined` below, and `not.toBeNull()` passes.
      expect(skeleton).toBeInstanceOf(HTMLElement);
      expect(skeleton?.querySelector(".rounded-full.size-7")).not.toBeNull();
      expect(skeleton?.querySelector("[data-name-bar].w-16 .h-2")).not.toBeNull();
    });

    it("breathes the skeleton three times, then fades the agent's picture in over 120 ms", async () => {
      vi.useFakeTimers();
      const { messenger, read } = slowMessenger();
      const animation = { cancel: () => undefined, finished: Promise.resolve() };
      const animate = vi.fn(() => animation as unknown as Animation);
      HTMLElement.prototype.animate = animate;
      // The box's own rise animates too, so each check picks the calls made on its element.
      const callsOn = (element: Element | null | undefined) =>
        animate.mock.calls.filter((_, index) => animate.mock.contexts[index] === element);
      try {
        const { page } = await openBox(messenger);
        const skeleton = page.querySelector("[data-agent-skeleton]");
        expect(callsOn(skeleton)).toHaveLength(0);
        await wait(300);
        expect(callsOn(skeleton)).toEqual([
          [
            [{ opacity: 1 }, { opacity: 0.55 }, { opacity: 1 }],
            expect.objectContaining({ duration: 1600, iterations: 3 }),
          ],
        ]);

        await act(async () => read.release());
        await settle();
        const chip = page.querySelector('button[aria-label="Ask Chief. Change agent."]');
        // StrictMode mounts the picture twice and cancels the first fade, so the last one is the one seen.
        expect(callsOn(chip?.firstElementChild).at(-1)).toEqual([
          [{ opacity: 0 }, { opacity: 1 }],
          expect.objectContaining({ duration: 120 }),
        ]);
      } finally {
        Reflect.deleteProperty(HTMLElement.prototype, "animate");
      }
    });
  });

  describe("couldn't load the agents", () => {
    it("says so in the box instead of throwing, with Try again and Open Studio", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { messenger, read } = slowMessenger();
      const { page, window } = await openBox(messenger);
      await typeIn(textBox(page), "Where are we?");
      await act(async () => read.fail(new Error("Studio is gone")));
      await settle();
      const dialog = page.querySelector('[role="dialog"]');

      expect(dialog?.textContent).toContain("Couldn't load your agents");
      expect(dialog?.textContent).toContain("Studio didn't answer.");
      expect(page.querySelector("textarea")).toBeNull();
      await press(byText(page, "button", "Open Studio"));
      expect(window.studioShown).toBe(1);

      messenger.rowsHeld = undefined;
      await press(byText(page, "button", "Try again"));
      expect(textBox(page).placeholder).toBe("Ask Chief anything");
      expect(textBox(page).value).toBe("Where are we?");
      expect(document.activeElement).toBe(textBox(page));
    });

    it("moves the focus to its title, so it's read out and Esc still closes the box", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { messenger, read } = slowMessenger();
      const { page, window } = await openBox(messenger);
      await typeIn(textBox(page), "Where are we?");
      await act(async () => read.fail(new Error("Studio is gone")));
      await settle();

      expect(document.activeElement?.textContent).toBe("Couldn't load your agents");
      await pressKey(document.activeElement, "Escape");
      expect(window.hidden).toBe(1);
    });
  });

  describe("the picker", () => {
    it("says when no agent matches the search, and keeps the search", async () => {
      const { page } = await openBox(new FakeMessenger([chat(chief), chat(liam)]));
      await pressKey(textBox(page), "Tab");
      const search = page.querySelector<HTMLInputElement>("[data-agent-picker] input");
      const status = page.querySelector('[data-agent-picker] [role="status"]');

      expect(status?.textContent).toBe("");
      if (search === null) throw new Error("the picker isn't open");
      await typeIn(search, "zed");
      expect(page.querySelectorAll('[role="option"]')).toHaveLength(0);
      expect(status?.textContent).toBe('No agent matches "zed"');
      expect(status?.className).not.toContain("hidden");
      expect(search.value).toBe("zed");
    });
  });

  describe("Try again", () => {
    it("says Sending… without the danger edge until the question is sent", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      messenger.refuse = "offline";
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");
      const bubble = () => page.querySelector("[data-question-bubble]");
      expect(bubble()?.className).toContain("border-danger");
      messenger.refuse = undefined;
      const send = new Held();
      messenger.sendHeld = send;
      await press(byText(page, "button", "Try again"));

      expect(page.querySelector("[data-sending]")?.textContent).toBe("Sending…");
      expect(bubble()?.className).not.toContain("border-danger");
      expect(byText(page, "button", "Try again")).toBeUndefined();
      await act(async () => send.release());
      await settle();
      expect(page.querySelector("[data-sending]")).toBeNull();
    });

    it("moves the focus to the text box, so Esc still closes the box", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      messenger.refuse = "offline";
      const { page, window } = await openBox(messenger);
      await ask(page, "Where are we?");
      messenger.refuse = undefined;
      messenger.sendHeld = new Held();
      const tryAgain = byText(page, "button", "Try again");
      if (!(tryAgain instanceof HTMLElement)) throw new Error("no Try again");
      tryAgain.focus();
      await press(tryAgain);

      expect(document.activeElement).toBe(textBox(page));
      await pressKey(document.activeElement, "Escape");
      expect(window.hidden).toBe(1);
    });

    it("goes back to Not sent when it fails again", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      messenger.refuse = "offline";
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");
      await press(byText(page, "button", "Try again"));

      expect(page.querySelector("[data-sending]")).toBeNull();
      expect(page.textContent).toContain("Not sent · Try again");
    });

    it("has a screen reader hear Sending… once when it sends the question again", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      messenger.refuse = "offline";
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");
      messenger.refuse = undefined;
      messenger.sendHeld = new Held();
      await press(byText(page, "button", "Try again"));

      const heard = statusesSaying(page, "Sending…");
      expect(heard).toHaveLength(1);
      expect(heard[0]?.querySelector("[data-sending]")).not.toBeNull();
    });

    it("says nothing under a question on its first send, to the eye or a screen reader", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      messenger.sendHeld = new Held();
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");

      expect(page.querySelector("[data-question]")).not.toBeNull();
      expect(page.querySelector("[data-sending]")).toBeNull();
      expect(statusesSaying(page, "Sending…")).toHaveLength(0);
    });
  });

  describe("Copy", () => {
    it("reads Copied with a tick for 2 s, said once to screen readers", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      const clipboard = new FakeClipboard();
      const { page } = await openBox(messenger, memoryStorage(), clipboard);
      await answered(page, messenger);
      vi.useFakeTimers();
      const copy = byText(page, "footer button", "Copy");
      await press(copy);

      expect(clipboard.copied).toEqual(["With the board."]);
      expect(copy?.textContent).toBe("Copied");
      // Named by its text, so a screen reader hears "Copied" too (HAL-19522).
      expect(copy?.hasAttribute("aria-label")).toBe(false);
      // The tick sits in the text's flow, so "Copied" keeps the link's underline and baseline.
      expect(copy?.querySelector(".inline-flex, .flex")).toBeNull();
      // Only the tick takes the success colour; the word keeps the link's (mockup QA8).
      expect(copy?.querySelector(".text-success svg")).not.toBeNull();
      expect(copy?.querySelector(".text-success")?.textContent).toBe("");
      expect(page.querySelector('footer [role="status"]')?.textContent).toBe("Copied");
      await wait(2000);
      expect(copy?.textContent).toBe("Copy");
      expect(page.querySelector('footer [role="status"]')?.textContent).toBe("");
    });

    it("reads Couldn't copy in the danger colour for 2 s when the clipboard refuses", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const messenger = new FakeMessenger([chat(chief)]);
      const { page } = await openBox(messenger, memoryStorage(), new FakeClipboard(true));
      await answered(page, messenger);
      vi.useFakeTimers();
      const copy = byText(page, "footer button", "Copy");
      await press(copy);

      expect(copy?.textContent).toBe("Couldn't copy");
      expect(copy?.hasAttribute("aria-label")).toBe(false);
      expect(copy?.querySelector(".text-danger")).not.toBeNull();
      expect(page.querySelector('footer [role="status"]')?.textContent).toBe("Couldn't copy");
      await wait(2000);
      expect(copy?.textContent).toBe("Copy");
    });
  });

  it("keeps the unsent text from last time while the agents are read", async () => {
    const storage = memoryStorage();
    new AskMemory(storage).setUnsent("Where are we with the release?");
    const { messenger } = slowMessenger();
    const { page } = await openBox(messenger, storage);

    expect(textBox(page).value).toBe("Where are we with the release?");
  });
});
