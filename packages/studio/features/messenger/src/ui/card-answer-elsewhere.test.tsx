// @vitest-environment jsdom
import type { InboxItem } from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { openChat, openMessenger } from "../test-support/page.tsx";
import { unmountAll } from "../test-support/render.tsx";

afterEach(unmountAll);

const page = "https://paperclip.acme.test/ACME/issues/ACME-7";

/** Chief's chat in Acme with its one open card, an ask to connect GitHub, with `fields` added, and its page in Paperclip unless `hasPage` is false. */
async function chatWithCard(fields: Partial<InboxItem>, hasPage = true) {
  const messaging = new FakeAgentMessaging();
  const acme = messaging.addSource({ label: "Paperclip · Acme" });
  const chief = messaging.addAgent(acme.id, { name: "Chief" });
  messaging.addConversation(chief.id);
  messaging.addInboxItem(acme.id, {
    question: "Chief asks to connect GitHub",
    from: { kind: "agent", agent: chief.id, name: "Chief" },
    options: [],
    ...(hasPage ? { webLink: { link: page, site: "Paperclip" } } : {}),
    ...fields,
  });
  const shown = await openMessenger(messaging);
  await openChat(shown, "Chief");
  return shown.querySelector("main ol [data-chat-card] article");
}

/** The text of each link on the card. */
function linkWords(card: Element | null): string[] {
  return [...(card?.querySelectorAll("a") ?? [])].map((link) => (link.textContent ?? "").trim());
}

verifies("messenger.answer-elsewhere", () => {
  it("says what is asked and Answer in Paperclip, with no buttons", async () => {
    const card = await chatWithCard({ answerElsewhere: { link: page } });

    expect(card?.textContent).toContain("Chief asks to connect GitHub");
    expect(linkWords(card)).toEqual([expect.stringMatching(/^Answer in Paperclip/)]);
    expect(card?.querySelector("a")?.getAttribute("href")).toBe(page);
    expect(card?.querySelectorAll("button")).toHaveLength(0);
  });

  it("says Answer in Paperclip as plain words when the source gives no page", async () => {
    const card = await chatWithCard({ answerElsewhere: { site: "Paperclip" } }, false);

    expect(card?.textContent).toContain("Answer in Paperclip");
    expect(card?.querySelectorAll("a")).toHaveLength(0);
    expect(card?.querySelectorAll("button")).toHaveLength(0);
  });

  it("doesn't say answering here answers it in the Inbox", async () => {
    const card = await chatWithCard({ answerElsewhere: { link: page } });

    expect(card?.textContent).not.toContain("Answering here answers it there.");
  });

  it("still says so on a card Halonic can answer", async () => {
    const card = await chatWithCard({ options: [{ id: "approve", label: "Approve" }] });

    expect(linkWords(card)).toEqual([expect.stringMatching(/^Open in Paperclip/)]);
    expect(card?.textContent).toContain("Answering here answers it there.");
  });
});
