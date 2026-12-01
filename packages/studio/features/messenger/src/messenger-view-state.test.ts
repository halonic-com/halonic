import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Messenger } from "./messenger.ts";
import { MessengerViewState } from "./messenger-view-state.ts";

/** Acme's page state, with one chat with Chief. */
function acme() {
  const messaging = new FakeAgentMessaging();
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const chief = messaging.addAgent(source.id, { name: "Chief" });
  const chat = messaging.addConversation(chief.id);
  return { view: new MessengerViewState(new Messenger(messaging)), chat };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("MessengerViewState", () => {
  it("gives a chat asked to show again once: a second take gets nothing", async () => {
    const { view, chat } = acme();

    expect(await view.reopen(chat.id)).toBe(true);

    expect(view.shown.take()).toBe(chat.id);
    expect(view.shown.take()).toBeUndefined();
  });

  it("starts no timer: an ask waits for the page, not for a clock", async () => {
    const { view, chat } = acme();
    vi.useFakeTimers();

    view.shown.ask(chat.id);
    view.shown.note(chat.id);
    view.shown.watch(() => {})();

    expect(vi.getTimerCount()).toBe(0);
  });
});
