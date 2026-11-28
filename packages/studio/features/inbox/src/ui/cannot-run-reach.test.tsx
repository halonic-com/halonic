// @vitest-environment jsdom

import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { render, unmountAll } from "../test-support/render.tsx";
import { AgentItemCard } from "./agent-item-card.tsx";

afterEach(unmountAll);

const now = new Date(2026, 10, 28, 10, 0);

/** Seventeen reasons, as many as pushed Decline out of the card on HAL-21305. */
const reasons = Array.from(
  { length: 17 },
  (_, index) => `Step ${index + 1} asks for \`acme-tool-${index + 1}\`, which isn't installed.`,
);

/** An agent's card whose stepper Halonic can't run, for 17 reasons, with its page in Paperclip. */
async function cannotRunCard(): Promise<HTMLElement> {
  const messaging = new FakeAgentMessaging({ now: () => now });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const item = messaging.addInboxItem(source.id, {
    question:
      "Set up the Acme release\n\nChief wants the release of acme/app set up before Monday.",
    options: [],
    webLink: { link: "https://paperclip.acme.test/ACME/issues/ACME-7", site: "Paperclip" },
  });
  const [read] = await messaging.listSources();
  return render(
    <AgentItemCard
      item={item}
      source={read}
      now={() => now}
      answer={() => new Promise(() => undefined)}
      readAttachment={(attachment) => messaging.readAttachment(attachment)}
      cannotRun={reasons}
    />,
  );
}

function declineOf(root: HTMLElement): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((each) => each.textContent === "Decline");
  if (found === undefined) throw new Error("no Decline");
  return found;
}

/** The elements in the card that scroll on their own, in a window taller than 576px. */
function scrollAreas(root: HTMLElement): HTMLElement[] {
  // `class`, not `className`: the callout's icon is an SVG, whose `className` is no string.
  return [...root.querySelectorAll<HTMLElement>("section, section *")].filter((each) =>
    (each.getAttribute("class") ?? "").split(" ").includes("overflow-y-auto"),
  );
}

// jsdom lays nothing out, so these hold the structure and classes that do it; the browser test
// (`features/workflows/e2e/card-bar-reach.spec.ts`) measures it.
verifies("inbox.cannot-run-reach", () => {
  it("puts the reasons in the one scroll area, after the agent's text, and Decline alone in the foot", async () => {
    const root = await cannotRunCard();
    const [body, ...others] = scrollAreas(root);
    expect(others).toEqual([]);
    if (body === undefined) throw new Error("no scroll area");
    expect(body.textContent).toContain("Halonic can't run this card's stepper:");
    expect(body.querySelectorAll("li")).toHaveLength(17);
    const text = body.textContent ?? "";
    expect(text.indexOf("before Monday")).toBeLessThan(text.indexOf("can't run"));

    const foot = declineOf(root).closest<HTMLElement>(".border-t");
    if (foot === null) throw new Error("no foot");
    expect(body.contains(foot)).toBe(false);
    expect(foot.className.split(" ")).toContain("shrink-0");
    expect(foot.textContent).not.toContain("can't run");
    expect(foot.querySelectorAll("li")).toHaveLength(0);
  });

  it("puts the card's page link in the body, after the reasons, so the foot holds only Decline", async () => {
    const root = await cannotRunCard();
    const [body] = scrollAreas(root);
    const text = body?.textContent ?? "";
    expect(text).toContain("Open in Paperclip");
    expect(text.indexOf("acme-tool-17")).toBeLessThan(text.indexOf("Open in Paperclip"));
    const foot = declineOf(root).closest<HTMLElement>(".border-t");
    expect(foot?.textContent).toBe("Decline");
  });

  it("lets the item pane scroll the whole card in a short window", async () => {
    const root = await cannotRunCard();
    for (const area of scrollAreas(root)) {
      expect(area.className.split(" ")).toContain("short:overflow-visible");
    }
  });
});
