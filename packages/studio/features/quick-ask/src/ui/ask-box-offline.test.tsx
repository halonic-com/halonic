// @vitest-environment jsdom
import type { ConversationRow } from "@halonicjs/studio-feature-messenger/api";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { answerState } from "../ask-answer.ts";
import {
  ask,
  byText,
  described,
  openBox,
  press,
  pressKey,
  textBox,
  typeIn,
} from "../test-support/box-page.tsx";
import {
  agent,
  chat,
  FakeMessenger,
  Held,
  message,
  offline,
} from "../test-support/fake-messenger.ts";
import { unmountAll } from "../test-support/render.tsx";

const chief = agent("Chief");
const liam = agent("Liam");
const workingChief = chat({ ...chief, activity: "working" });
const lost =
  "Lost the connection to Paperclip · Acme. The answer will still show up in your chat with Chief.";

afterEach(() => {
  unmountAll();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  vi.restoreAllMocks();
});

/**
 * Stubs the page's `animate`, which jsdom lacks, so the box animates as in a browser, and gives
 * the calls made on one element. The working line's dot breathes through it, not a class.
 */
function stubAnimate(): (element: Element | null | undefined) => unknown[] {
  const animation = { cancel: () => undefined, finished: Promise.resolve() };
  const animate = vi.fn(() => animation as unknown as Animation);
  HTMLElement.prototype.animate = animate;
  return (element) =>
    animate.mock.calls.filter((_, index) => animate.mock.contexts[index] === element);
}

/** Puts `rows` in the fake's chats and tells the box that the source changed. */
async function sourceNow(messenger: FakeMessenger, rows: ConversationRow[]): Promise<void> {
  messenger.chats = rows;
  await act(async () => messenger.change("acme"));
}

/** The picker's row for `name`, with the picker open. */
async function pickerRow(page: HTMLElement, name: string): Promise<Element | undefined> {
  if (page.querySelector("[data-agent-picker]") === null) await pressKey(textBox(page), "Tab");
  return byText(page, '[role="option"]', name);
}

verifies("quick-ask.offline", () => {
  describe("the hint row", () => {
    it("says the picked agent's source is offline with a still amber dot, and still takes typing and Ask", async () => {
      const callsOn = stubAnimate();
      const messenger = new FakeMessenger([offline(chat(chief))]);
      const { page } = await openBox(messenger);
      const hint = page.querySelector("footer [data-source-offline]");
      const dot = hint?.querySelector(".bg-attention-fill");

      expect(hint?.textContent).toBe("Paperclip · Acme is offline");
      expect(hint?.className).toContain("ms-auto");
      expect(dot?.getAttribute("aria-hidden")).toBe("true");
      expect(callsOn(dot)).toHaveLength(0);
      expect(dot?.className).not.toContain("animate");
      await typeIn(textBox(page), "Where are we?");
      expect(page.querySelector('button[aria-label="Ask"]')?.className).toContain("bg-primary");
      await pressKey(textBox(page), "Enter");
      expect(page.textContent).toContain("Not sent · Try again");
    });

    it("has the text box say the source is offline with its keys, for screen readers", async () => {
      const { page } = await openBox(new FakeMessenger([offline(chat(chief))]));

      expect(described(textBox(page))).toBe(
        "Enter ask Tab another agent Esc close Paperclip · Acme is offline",
      );
    });

    it("follows the source going offline and coming back while the box shows", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      const { page } = await openBox(messenger);
      expect(page.querySelector("[data-source-offline]")).toBeNull();

      await sourceNow(messenger, [offline(chat(chief))]);
      expect(page.querySelector("[data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );

      await sourceNow(messenger, [chat(chief)]);
      expect(page.querySelector("[data-source-offline]")).toBeNull();
      expect(described(textBox(page))).toBe("Enter ask Tab another agent Esc close");
    });

    it("says the source is offline when the read lists the chat but not its agent", async () => {
      // An offline source's agents can be missing from a read that still lists its chats; the
      // click test's step 19 found the lost line but no hint that way (HAL-22551).
      const messenger = new FakeMessenger([chat(chief)]);
      const { page } = await openBox(messenger);
      await sourceNow(messenger, [{ ...offline(chat(chief)), agents: [] }]);

      expect(page.querySelector("[data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );
      expect(textBox(page).placeholder).toBe("Ask Chief anything");
    });

    it("says the source is offline with the lost line when the agents' watch no longer hears changes", async () => {
      // The host doesn't report a source going offline as a change when another request found it
      // first, so only a read that happens to start later sees it. The click test's step 19 found
      // the lost line but no hint and no Offline in the picker when that was the answer's read
      // alone (HAL-22587); here the agents' watch misses the change for good.
      const messenger = new FakeMessenger([workingChief, chat(liam)]);
      const { page } = await openBox(messenger);
      expect(messenger.listeners.size).toBe(1);
      const [agentsWatch] = messenger.listeners;
      if (agentsWatch !== undefined) messenger.listeners.delete(agentsWatch);
      await ask(page, "Where are we?");

      await sourceNow(messenger, [offline(workingChief), chat(liam)]);
      expect(page.querySelector("[data-lost-connection]")?.textContent).toBe(lost);
      expect(page.querySelector("footer [data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );
      expect((await pickerRow(page, "Chief"))?.textContent).toContain("Offline");
    });

    it("keeps the hint offline when an older read of the agents lands after the answer's newer one", async () => {
      const messenger = new FakeMessenger([workingChief, chat(liam)]);
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");
      const held = new Held();
      const online = messenger.chats;
      vi.spyOn(messenger, "rows").mockImplementationOnce(async () => {
        await held.promise;
        return online;
      });
      // The agents' watch hears first and reads online rows, held; the answer's read lands offline.
      await sourceNow(messenger, [offline(workingChief), chat(liam)]);
      expect(messenger.rows).toHaveBeenCalledTimes(2);
      expect(page.querySelector("footer [data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );

      await act(async () => held.release());
      expect(page.querySelector("footer [data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );
    });

    it("keeps the agents shown when a read again finds none", async () => {
      const messenger = new FakeMessenger([chat(chief), chat(liam)]);
      const { page } = await openBox(messenger);
      await sourceNow(messenger, []);

      expect(textBox(page).placeholder).toBe("Ask Chief anything");
      expect((await pickerRow(page, "Chief"))?.textContent).toContain("Chief");
    });

    it("keeps the picked agent when a read again lacks its chat", async () => {
      const messenger = new FakeMessenger([chat(chief), chat(liam)]);
      const { page } = await openBox(messenger);
      await sourceNow(messenger, [chat(liam)]);

      expect(textBox(page).placeholder).toBe("Ask Chief anything");
    });

    it("keeps reading the agents after a read fails, and says so", async () => {
      const messenger = new FakeMessenger([chat(chief)]);
      const { page } = await openBox(messenger);
      const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const rows = vi.spyOn(messenger, "rows").mockRejectedValueOnce(new Error("offline"));
      await sourceNow(messenger, [offline(chat(chief))]);
      expect(logged).toHaveBeenCalledOnce();
      expect(page.querySelector("[data-source-offline]")).toBeNull();

      rows.mockRestore();
      await sourceNow(messenger, [offline(chat(chief))]);
      expect(page.querySelector("[data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );
    });

    it("asks again once the source is back, in a box opened while it was offline", async () => {
      const messenger = new FakeMessenger([offline(chat(chief))]);
      const { page } = await openBox(messenger);
      await sourceNow(messenger, [chat(chief)]);
      await ask(page, "Where are we?");

      expect(page.textContent).not.toContain("Not sent");
      expect(messenger.messagesOf.get("chat-Chief")?.map((each) => each.body)).toEqual([
        "Where are we?",
      ]);
    });
  });

  describe("the picker", () => {
    it("shows Offline with an amber dot for an agent whose source isn't online, and still picks it", async () => {
      const { page } = await openBox(new FakeMessenger([workingChief, offline(chat(liam))]));
      const liamRow = await pickerRow(page, "Liam");
      const chiefRow = await pickerRow(page, "Chief");
      const dot = liamRow?.querySelector(".bg-attention-fill");

      expect(dot?.parentElement?.textContent).toBe("Offline");
      expect(dot?.getAttribute("aria-hidden")).toBe("true");
      // Muted like Working and Idle: amber text is too faint on the row in use (HAL-21545).
      expect(dot?.parentElement?.className).toContain("text-fg-muted");
      expect(liamRow?.querySelector(".text-attention")).toBeNull();
      expect(liamRow?.textContent).not.toContain("Idle");
      expect(chiefRow?.textContent).toContain("Working");
      expect(chiefRow?.querySelector(".bg-attention-fill")).toBeNull();
      await press(liamRow);
      expect(textBox(page).placeholder).toBe("Ask Liam anything");
      expect(page.querySelector("[data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );
    });

    it("follows an agent's source going offline and coming back while the box shows", async () => {
      const messenger = new FakeMessenger([chat(chief), chat(liam)]);
      const { page } = await openBox(messenger);

      await sourceNow(messenger, [chat(chief), offline(chat(liam))]);
      expect((await pickerRow(page, "Liam"))?.textContent).toContain("Offline");

      await sourceNow(messenger, [chat(chief), chat(liam)]);
      const row = await pickerRow(page, "Liam");
      expect(row?.textContent).not.toContain("Offline");
      expect(row?.textContent).toContain("Idle");
    });
  });

  describe("while the agent works", () => {
    it("gives the working line way to the lost connection, and brings it back once the source is online", async () => {
      const callsOn = stubAnimate();
      const messenger = new FakeMessenger([workingChief]);
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");
      const working = page.querySelector("[data-working] span");
      expect(working?.parentElement?.textContent).toBe("Chief is working");
      // The working dot breathes through the stub, so the amber dot's silence below means still.
      expect(callsOn(working)).not.toHaveLength(0);

      await sourceNow(messenger, [offline(workingChief)]);
      const line = page.querySelector("[data-lost-connection]");
      const dot = line?.querySelector(".bg-attention-fill");
      expect(page.querySelector("[data-working]")).toBeNull();
      expect(line?.textContent).toBe(lost);
      expect(page.querySelector("footer [data-source-offline]")?.textContent).toBe(
        "Paperclip · Acme is offline",
      );
      // The lost line already says where the answer comes, so it stands alone (HAL-21545).
      expect(page.querySelector("[data-pending]")?.textContent).toBe(lost);
      // The dot stays on the first line when the words wrap.
      expect(line?.className).toContain("items-start");
      expect(dot?.className).toContain("mt-1.5");
      expect(dot?.getAttribute("aria-hidden")).toBe("true");
      expect(callsOn(dot)).toHaveLength(0);
      expect(dot?.className).not.toContain("animate");

      await sourceNow(messenger, [workingChief]);
      expect(page.querySelector("[data-lost-connection]")).toBeNull();
      expect(page.querySelector("[data-working]")?.textContent).toBe("Chief is working");
      expect(page.querySelector("[data-pending]")?.textContent).toContain("You can close this.");
    });

    it("clears the first question's lost connection once a second question goes out", async () => {
      const messenger = new FakeMessenger([workingChief, chat(liam)]);
      const { page } = await openBox(messenger);
      await ask(page, "Where are we?");
      await sourceNow(messenger, [offline(workingChief), chat(liam)]);
      expect(page.querySelector("[data-lost-connection]")?.textContent).toBe(lost);

      await press(await pickerRow(page, "Liam"));
      messenger.sentAt = "2026-11-25T13:42:00.000Z";
      await ask(page, "And the release?");
      const first = page.querySelector("[data-question]")?.closest("li");

      // Only the newest question's answer is watched, so the first one's line would never end.
      expect(first?.querySelector("[data-lost-connection]")).toBeNull();
      expect(first?.textContent).toContain(
        "You can close this. The answer comes to your chat with Chief.",
      );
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

    it("counts a signed-out source as not online", () => {
      const source = chat(chief).source;
      if (source === undefined) throw new Error("the chat has no source");
      const signedOut = { ...source, state: { kind: "signed-out" as const } };
      const sentAt = "2026-11-25T13:40:00Z";

      expect(
        answerState({ agent: chief, cards: [], messages: [], sentAt, source: signedOut }),
      ).toEqual({ kind: "offline", source: "Paperclip · Acme" });
    });
  });
});

verifies("quick-ask.box", () => {
  it("sends with Try again to the agent as last read, once its source is back", async () => {
    const messenger = new FakeMessenger([offline(chat(chief))]);
    const { page } = await openBox(messenger);
    await ask(page, "Where are we?");
    expect(page.textContent).toContain("Not sent · Try again");

    await sourceNow(messenger, [chat(chief)]);
    await press(byText(page, "button", "Try again"));

    expect(page.textContent).not.toContain("Not sent");
    expect(messenger.messagesOf.get("chat-Chief")?.map((each) => each.body)).toEqual([
      "Where are we?",
    ]);
  });

  it("sends with Try again to the agent it was asked, after another agent was picked", async () => {
    const messenger = new FakeMessenger([offline(chat(chief)), chat(liam)]);
    const { page } = await openBox(messenger);
    await ask(page, "Where are we?");
    expect(page.textContent).toContain("Not sent · Try again");

    await press(await pickerRow(page, "Liam"));
    await sourceNow(messenger, [chat(chief), chat(liam)]);
    await press(byText(page, "button", "Try again"));

    expect(messenger.messagesOf.get("chat-Chief")?.map((each) => each.body)).toEqual([
      "Where are we?",
    ]);
    expect(messenger.messagesOf.get("chat-Liam") ?? []).toEqual([]);
  });
});
