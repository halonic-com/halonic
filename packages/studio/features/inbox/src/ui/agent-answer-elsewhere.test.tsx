// @vitest-environment jsdom

import type { InboxItem } from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { render, unmountAll } from "../test-support/render.tsx";
import { AgentItemCard } from "./agent-item-card.tsx";

afterEach(unmountAll);

const asked = new Date(2026, 10, 24, 10, 0);
const page = "https://paperclip.acme.test/ACME/issues/ACME-7";
const answerPage = `${page}#card-1`;
const elsewhere: Partial<InboxItem> = {
  webLink: { link: page, site: "Paperclip" },
  answerElsewhere: { link: answerPage },
};

/** The card of an open Acme item without options (the fake's default is Yes and No), with `fields` added. */
async function cardWith(fields: Partial<InboxItem>) {
  const messaging = new FakeAgentMessaging({ now: () => asked });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const item = messaging.addInboxItem(source.id, {
    question: "Review the Acme landing page",
    options: [],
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

/** Whether the card has the reply field, "Your answer". */
function hasReplyField(root: HTMLElement): boolean {
  return (
    root.querySelector("textarea") !== null && (root.textContent ?? "").includes("Your answer")
  );
}

/** The card's buttons named `name`. */
function buttons(root: HTMLElement, name: string): HTMLButtonElement[] {
  return [...root.querySelectorAll("button")].filter((button) => button.textContent === name);
}

/** The card's links whose text starts "Open in". */
function openLinks(root: HTMLElement): HTMLAnchorElement[] {
  return [...root.querySelectorAll("a")].filter((link) =>
    (link.textContent ?? "").startsWith("Open in"),
  );
}

const kinds: readonly [string, Partial<InboxItem>][] = [
  ["a Paperclip task", { kind: "task" }],
  ["a mention", { kind: "comment", question: "Bo mentioned you on ACME-7" }],
  [
    "a connection card",
    {
      kind: "elsewhere",
      question: "Connect GitHub?",
      options: [{ id: "connect", label: "Connect" }],
    },
  ],
];

verifies("inbox.answer-elsewhere", () => {
  describe("an item answered only on its source's page", () => {
    it.each(kinds)(
      "shows %s with no reply field or options, and its Open in link",
      async (_name, fields) => {
        const root = await cardWith({ ...fields, ...elsewhere });

        expect(hasReplyField(root)).toBe(false);
        expect(buttons(root, "Connect")).toEqual([]);
        expect(buttons(root, "Send answer")).toEqual([]);
        const links = openLinks(root);
        expect(links).toHaveLength(1);
        expect(links[0]?.textContent).toContain("Open in Paperclip");
        expect(links[0]?.getAttribute("href")).toBe(answerPage);
      },
    );

    it("keeps the reply field for an item without it", async () => {
      const root = await cardWith({ kind: "task", webLink: { link: page, site: "Paperclip" } });

      expect(hasReplyField(root)).toBe(true);
    });

    it("keeps the options for an item without it", async () => {
      const root = await cardWith({ options: [{ id: "connect", label: "Connect" }] });

      expect(buttons(root, "Connect")).toHaveLength(1);
    });
  });
});
