// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import {
  button,
  disposeScenes,
  item,
  mountInbox,
  noScreenLock,
  open,
  press,
  text,
} from "../../test-support/phone-inbox-scene.tsx";
import { type } from "../../test-support/phone-messenger-scene.tsx";
import { unmountAll } from "../../test-support/render.tsx";

// The reply box's cases live here, next to `phone-inbox.test.tsx`, which is near the line limit.

afterEach(() => {
  unmountAll();
  disposeScenes();
});

const withOptions = item();
const withoutOptions = item({ options: [] });

/** The button's accessible description: the text of the elements it's described by. */
function description(element: HTMLElement): string {
  const ids = element.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
}

/** Opens the card and, on a card with options, its reply box. */
async function openReply(card: typeof withOptions): Promise<void> {
  await open("Ship phase 2 now?");
  if (card.options.length > 0) await press("Reply");
}

verifies("remote.phone-inbox-parts", () => {
  it.each([
    ["with options", "nothing", withOptions, ""],
    ["with options", "only spaces", withOptions, "   "],
    ["without options", "nothing", withoutOptions, ""],
    ["without options", "only spaces", withoutOptions, " \n "],
  ])("keeps Reply off on a card %s while the box holds %s, and sends nothing", async (...args) => {
    const [, , card, text] = args;
    const { scene } = await mountInbox([card]);
    await openReply(card);
    type(text);
    expect(button("Reply").getAttribute("aria-disabled")).toBe("true");
    await press("Reply");
    expect(scene.tunnel.sentOf("msg-answer")).toEqual([]);
  });

  it.each([
    ["with options", withOptions],
    ["without options", withoutOptions],
  ])("says why Reply is off on a card %s while the box is empty", async (_, card) => {
    await mountInbox([card]);
    await openReply(card);
    type("   ");
    expect(description(button("Reply"))).toBe("Type a reply first.");
    type("Ship it");
    expect(button("Reply").getAttribute("aria-describedby")).toBeNull();
  });

  it("says only the other reason while Reply is off for one and the box is empty", async () => {
    await mountInbox([withoutOptions], { screenLock: false });
    await openReply(withoutOptions);
    expect(description(button("Reply"))).toContain(noScreenLock);
    expect(text()).not.toContain("Type a reply first.");
  });

  it.each([
    ["with options", withOptions],
    ["without options", withoutOptions],
  ])("sends a reply on a card %s trimmed", async (_, card) => {
    const { scene } = await mountInbox([card]);
    await openReply(card);
    type("  Ship it on Monday \n");
    expect(button("Reply").getAttribute("aria-disabled")).toBeNull();
    await press("Reply");
    expect(scene.tunnel.sentOf("msg-answer")).toEqual([
      expect.objectContaining({
        item: "i-1",
        answer: { kind: "reply", text: "Ship it on Monday" },
      }),
    ]);
  });
});
