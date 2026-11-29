// @vitest-environment jsdom

import type { InboxItem } from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { render, unmountAll } from "../test-support/render.tsx";
import { AgentItemCard } from "./agent-item-card.tsx";

afterEach(unmountAll);

const asked = new Date(2026, 10, 29, 10, 0);
const page = "https://paperclip.acme.test/ACME/issues/ACME-7";
const answerPage = `${page}#card-1`;

/** What the item's source is when its card shows. */
type SourceState = "online" | "signed-out" | "offline";

/** The card of Acme Clicky's ask to connect GitHub, with `fields` added, and its page in Paperclip unless `hasPage` is false. */
async function cardWith(fields: Partial<InboxItem>, hasPage = true, state: SourceState = "online") {
  const messaging = new FakeAgentMessaging({ now: () => asked });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const item = messaging.addInboxItem(source.id, {
    question: "Acme Clicky asks to connect GitHub",
    options: [],
    ...(hasPage ? { webLink: { link: page, site: "Paperclip" } } : {}),
    ...fields,
  });
  if (state === "signed-out") messaging.signOut(source.id);
  if (state === "offline") messaging.goOffline(source.id);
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

/** The card's buttons named `name`. */
function buttons(root: HTMLElement, name: string): HTMLButtonElement[] {
  return [...root.querySelectorAll("button")].filter((button) => button.textContent === name);
}

/** The kinds a source answers on its own page, each with the fields its item has. */
const kinds: readonly [string, Partial<InboxItem>][] = [
  ["a Paperclip task", { kind: "task" }],
  ["a mention", { kind: "comment", question: "Bo mentioned you on ACME-7" }],
  ["a connection card", { kind: "elsewhere", options: [{ id: "connect", label: "Connect" }] }],
];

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

  it.each(kinds)(
    "shows %s with no reply field or options, and one link to answer it",
    async (_name, fields) => {
      const root = await cardWith({ ...fields, answerElsewhere: { link: answerPage } });

      expect(root.querySelector("textarea")).toBeNull();
      expect(root.textContent).not.toContain("Your answer");
      expect(buttons(root, "Connect")).toEqual([]);
      expect(buttons(root, "Send answer")).toEqual([]);
      expect(linkWords(root)).toEqual([expect.stringMatching(/^Answer in Paperclip/)]);
      expect(root.querySelector("a")?.getAttribute("href")).toBe(answerPage);
    },
  );

  it("says Answer in Paperclip as plain words when the source gives no page", async () => {
    const root = await cardWith({ answerElsewhere: { site: "Paperclip" } }, false);

    expect(root.textContent).toContain("Answer in Paperclip");
    expect(root.querySelectorAll("a")).toHaveLength(0);
    expect(root.querySelector("textarea")).toBeNull();
    expect(root.querySelectorAll("button")).toHaveLength(0);
  });

  describe("while its source can't take answers", () => {
    it("doesn't ask to sign in again, since nothing is sent from the card", async () => {
      const root = await cardWith({ answerElsewhere: { link: page } }, true, "signed-out");

      expect(root.textContent).not.toContain("Sign in again");
      expect(linkWords(root)).toEqual([expect.stringMatching(/^Answer in Paperclip/)]);
    });

    it("doesn't say Offline", async () => {
      const root = await cardWith({ answerElsewhere: { link: page } }, true, "offline");

      expect(root.textContent).not.toContain("Offline, as of");
    });

    it("still says so on an item Halonic can answer", async () => {
      const signedOut = await cardWith({}, true, "signed-out");
      expect(signedOut.textContent).toContain("Sign in again to send your answer.");
      unmountAll();

      const offline = await cardWith({}, true, "offline");
      expect(offline.textContent).toContain("Offline, as of");
    });
  });

  it("keeps the reply field of an item Halonic can answer", async () => {
    const root = await cardWith({});

    expect(linkWords(root)).toEqual([expect.stringMatching(/^Open in Paperclip/)]);
    expect(root.querySelector("textarea")).not.toBeNull();
    expect(root.textContent).toContain("Your answer");
  });

  it("keeps the options of an item Halonic can answer", async () => {
    const root = await cardWith({ options: [{ id: "connect", label: "Connect" }] });

    expect(buttons(root, "Connect")).toHaveLength(1);
  });
});
