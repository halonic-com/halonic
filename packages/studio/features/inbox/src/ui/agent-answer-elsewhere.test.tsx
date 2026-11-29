// @vitest-environment jsdom

import type { InboxItem } from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { render, unmountAll } from "../test-support/render.tsx";
import { AgentItemCard } from "./agent-item-card.tsx";

afterEach(unmountAll);

const asked = new Date(2026, 10, 29, 10, 0);
const page = "https://paperclip.acme.test/ACME/issues/ACME-7";

/** The card of Acme Clicky's ask to connect GitHub, with `fields` added, and its page in Paperclip unless `hasPage` is false. */
async function cardWith(fields: Partial<InboxItem>, hasPage = true) {
  const messaging = new FakeAgentMessaging({ now: () => asked });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const item = messaging.addInboxItem(source.id, {
    question: "Acme Clicky asks to connect GitHub",
    options: [],
    ...(hasPage ? { webLink: { link: page, site: "Paperclip" } } : {}),
    ...fields,
  });
  const [read] = await messaging.listSources();
  return render(
    <AgentItemCard
      item={item}
      source={read}
      now={() => asked}
      answer={(answer) => messaging.answer(item.id, answer)}
      readAttachment={(attachment) => messaging.readAttachment(attachment)}
    />,
  );
}

/** The text of each link on the card. */
function linkWords(root: HTMLElement): string[] {
  return [...root.querySelectorAll("a")].map((link) => (link.textContent ?? "").trim());
}

verifies("inbox.answer-elsewhere", () => {
  it("says what is asked and Answer in Paperclip, with no reply field and no buttons", async () => {
    const root = await cardWith({ answerElsewhere: { link: page } });

    expect(root.querySelector("section h2")?.textContent).toBe(
      "Acme Clicky asks to connect GitHub",
    );
    expect(linkWords(root)).toEqual([expect.stringMatching(/^Answer in Paperclip/)]);
    expect(root.querySelector("a")?.getAttribute("href")).toBe(page);
    expect(root.querySelector("textarea")).toBeNull();
    expect(root.querySelectorAll("button")).toHaveLength(0);
  });

  it("says Answer in Paperclip as plain words when the source gives no page", async () => {
    const root = await cardWith({ answerElsewhere: { site: "Paperclip" } }, false);

    expect(root.textContent).toContain("Answer in Paperclip");
    expect(root.querySelectorAll("a")).toHaveLength(0);
    expect(root.querySelector("textarea")).toBeNull();
    expect(root.querySelectorAll("button")).toHaveLength(0);
  });

  it("keeps the reply field of an item Halonic can answer", async () => {
    const root = await cardWith({});

    expect(linkWords(root)).toEqual([expect.stringMatching(/^Open in Paperclip/)]);
    expect(root.querySelector("textarea")).not.toBeNull();
  });
});
