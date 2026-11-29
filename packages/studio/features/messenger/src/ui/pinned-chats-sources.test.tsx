// @vitest-environment jsdom
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PinnedChat } from "../chat-pins.ts";
import { polyfillModals } from "../test-support/modal.ts";
import { chatMenu, openChat, openMessenger, rowNames } from "../test-support/page.tsx";
import { unmountAll } from "../test-support/render.tsx";

beforeEach(polyfillModals);
afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
  localStorage.clear();
});

/** The key the page keeps its pins under on this device. */
const pinsKey = "halonic.messenger.pins";

/**
 * Acme's chats with Chief and Mara, the shown account's, and Ledger's from Old, an account that is
 * no longer shown. The sources list only Acme, but until `readShownOnly` the chats read still list
 * Old's too, as a read does that lands while the shown account changes or a connection goes
 * (HAL-21537).
 */
function acmeWithOldRead() {
  let minute = 0;
  const messaging = new FakeAgentMessaging({
    now: () => new Date(Date.UTC(2026, 10, 29, 9, minute++)),
  });
  const acme = messaging.addSource({ label: "Paperclip · Acme" });
  const old = messaging.addSource({ label: "Paperclip · Old" });
  for (const name of ["Chief", "Mara"]) {
    const chat = messaging.addConversation(messaging.addAgent(acme.id, { name }).id);
    messaging.addMessage(chat.id, { body: `${name} here.` });
  }
  const ledger = messaging.addConversation(messaging.addAgent(old.id, { name: "Ledger" }).id);
  messaging.addMessage(ledger.id, { body: "Ledger here." });

  const sources = messaging.listSources.bind(messaging);
  const conversations = messaging.listConversations.bind(messaging);
  vi.spyOn(messaging, "listSources").mockImplementation(async () =>
    (await sources()).filter((source) => source.id === acme.id),
  );
  const reads = { shownOnly: false };
  vi.spyOn(messaging, "listConversations").mockImplementation(async () => {
    const read = await conversations();
    return reads.shownOnly ? read.filter((each) => each.source === acme.id) : read;
  });
  // From now on the chats are read for the shown account only.
  const readShownOnly = () => {
    reads.shownOnly = true;
  };
  return { messaging, acme, old, ledger, readShownOnly };
}

/** The pins the page keeps on this device. */
function storedPins(): PinnedChat[] {
  return JSON.parse(localStorage.getItem(pinsKey) ?? "[]");
}

verifies("messenger.pinned-chats", () => {
  it("never files the open chat's pin under a source the read doesn't list", async () => {
    const { messaging, readShownOnly } = acmeWithOldRead();
    const page = await openMessenger(messaging);
    await openChat(page, "Ledger");
    readShownOnly();
    await chatMenu(page, "Ledger", "Pin chat");

    expect(storedPins()).toEqual([]);
    // The chats are read again, for the shown account only.
    expect(rowNames(page)).toEqual(["Mara", "Chief"]);
  });

  it("keeps another account's own pin when its chat's Unpin chat is picked", async () => {
    const { messaging, old, ledger, readShownOnly } = acmeWithOldRead();
    const kept = [{ source: old.id, conversation: ledger.id }];
    localStorage.setItem(pinsKey, JSON.stringify(kept));
    const page = await openMessenger(messaging);
    await openChat(page, "Ledger");
    readShownOnly();
    await chatMenu(page, "Ledger", "Unpin chat");

    expect(storedPins()).toEqual(kept);
    expect(rowNames(page)).toEqual(["Mara", "Chief"]);
  });

  it("files the open chat's pin under the shown account's source", async () => {
    const { messaging, acme } = acmeWithOldRead();
    const page = await openMessenger(messaging);
    await openChat(page, "Mara");
    await chatMenu(page, "Mara", "Pin chat");

    expect(storedPins().map((pin) => pin.source)).toEqual([acme.id]);
  });
});
