// @vitest-environment jsdom

import { InfoIcon, SKELETON_AFTER_MS, WifiIcon } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { GatewayScene, SCENE_COMPUTER } from "../../test-support/gateway-scene.ts";
import {
  answeredAt,
  button,
  disposeScenes,
  heading,
  hire,
  item,
  mountInbox,
  noScreenLock,
  open,
  press,
  reread,
  result,
  row,
  scenes,
  step,
  text,
} from "../../test-support/phone-inbox-scene.tsx";
import { render, unmountAll } from "../../test-support/render.tsx";
import type { OwnerCheckReady } from "../gateway-client.ts";
import { RECONNECT_TO_ANSWER, UPDATE_TO_ANSWER, waitForComputerToAnswer } from "../remote-view.ts";
import { timeOf } from "./inbox-words.ts";
import { PhoneInbox } from "./phone-inbox.tsx";

afterEach(() => {
  unmountAll();
  disposeScenes();
});

verifies("remote.phone-inbox", () => {
  it("lists what waits, and answers a card once with what the person picked", async () => {
    const { scene } = await mountInbox([item(), hire]);
    expect(heading()).toBe("Needs you, 2 waiting");
    await open("Ship phase 2 now?");
    expect(document.activeElement?.textContent).toBe("Ship phase 2 now?");
    await press("Today");
    expect(scene.tunnel.sentOf("msg-answer")).toEqual([
      expect.objectContaining({
        item: "i-1",
        answer: { kind: "option", option: "today" },
        confirmed: true,
      }),
    ]);
    await result(scene, { outcome: "answered", answeredAt });
    expect(text()).toContain(`You chose: Today · ${timeOf(answeredAt)}`);
    // The pressed option is gone, so the focus moves to Next.
    expect(document.activeElement).toBe(button("Next"));
    await press("Next");
    expect(text()).toContain("Needs you");
    expect(document.activeElement).toBe(row("Ship phase 2 now?"));
  });

  it("puts the focus back on the card's row after Back", async () => {
    await mountInbox([item(), hire]);
    await open("Hire a designer?");
    await press("Inbox");
    expect(document.activeElement).toBe(row("Hire a designer?"));
  });

  it("puts the focus on the title when the last card has left the Inbox", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await press("Today");
    await result(scene, { outcome: "answered", answeredAt });
    await reread(scene, []);
    await press("Next");
    expect(document.activeElement?.textContent).toBe("Nothing is waiting for you");
  });

  it("offers Back on a card that is gone from Paperclip", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await press("Today");
    await result(scene, { outcome: "refused", reason: "not-found" });
    expect(text()).toContain("This card is gone from Paperclip.");
    expect(document.activeElement).toBe(button("Back"));
  });

  it("says the answers wait for the computer while it isn't answering", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await step(() => scene.tunnel.status("unreachable"));
    expect(text()).toContain(
      `You can answer once ${SCENE_COMPUTER} answers again. Nothing is sent later.`,
    );
    await step(() => scene.tunnel.status("phoneOffline"));
    expect(text()).toContain("You can answer once your phone reconnects.");
    expect(text()).not.toContain("Nothing is sent later.");
  });

  it("sends no answer pressed while the computer isn't answering, then or once it answers again", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await step(() => scene.tunnel.status("unreachable"));
    await press("Today");
    expect(scene.tunnel.sentOf("msg-answer")).toEqual([]);

    await step(() => {
      scene.connect();
      scene.list([]);
    });
    expect(text()).not.toContain("Nothing is sent later.");
    expect(scene.tunnel.sentOf("msg-answer")).toEqual([]);
  });

  it("puts the focus on Needs you when the card has left a list that still holds others", async () => {
    const { scene } = await mountInbox([item(), hire]);
    await open("Ship phase 2 now?");
    await press("Today");
    await result(scene, { outcome: "answered", answeredAt });
    await reread(scene, [hire]);
    await press("Next");
    expect(document.activeElement).toBe(document.querySelector("section h2"));
    expect(document.activeElement?.textContent).toContain("Needs you");
  });

  it("moves the focus to Needs you when the focused row leaves on the next read", async () => {
    const { scene } = await mountInbox([item(), hire]);
    await open("Ship phase 2 now?");
    await press("Today");
    await result(scene, { outcome: "answered", answeredAt });
    // Next comes before the host's re-read: the answered card's row takes the focus, then leaves.
    await press("Next");
    expect(document.activeElement).toBe(row("Ship phase 2 now?"));
    await reread(scene, [hire]);
    expect(document.activeElement).toBe(document.querySelector("section h2"));
  });

  it("says who answered first when the card was answered elsewhere", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await press("Later");
    const by = { kind: "person", name: "Mara" } as const;
    await result(scene, { outcome: "already-answered", by, answeredAt });
    expect(text()).toContain(`Answered in Paperclip by Mara at ${timeOf(answeredAt)}`);
  });

  it("names the computer when the person already answered the card there", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await press("Today");
    await result(scene, { outcome: "already-answered", by: { kind: "me" }, answeredAt });
    expect(text()).toContain(`Answered on ${SCENE_COMPUTER} at ${timeOf(answeredAt)}`);
    expect(button("Today").getAttribute("aria-disabled")).toBe("true");
    await press("Next");
    expect(text()).toContain("Needs you");
  });

  it("keeps a risky card on the computer, buttons off, while phones may not answer risky ones", async () => {
    const { scene } = await mountInbox([hire]);
    expect(text()).toContain("Answer this on your computer");
    expect(row("Hire a designer?").textContent).toContain("Answer this on your computer");
    await open("Hire a designer?");
    expect(text()).toContain("Answer this on your computer.");
    expect(button("Today").getAttribute("aria-disabled")).toBe("true");
    await press("Today");
    expect(scene.tunnel.sentOf("msg-answer")).toEqual([]);
  });

  it("answers a risky card once the computer lets phones answer risky approvals", async () => {
    const { scene } = await mountInbox([hire]);
    await step(() => scene.push([], true));
    await open("Hire a designer?");
    expect(text()).not.toContain("Answer this on your computer.");
    await press("Today");
    expect(scene.tunnel.sentOf("msg-answer")).toHaveLength(1);
  });

  it("reads but answers nothing on a phone without a screen lock", async () => {
    const { scene, settingsOpened } = await mountInbox([item()], { screenLock: false });
    await open("Ship phase 2 now?");
    expect(text()).toContain("Ship phase 2 now?");
    expect(text()).toContain(
      "Set a screen lock on this phone to answer from it. Reading still works.",
    );
    await press("Today");
    expect(scene.tunnel.sentOf("msg-answer")).toEqual([]);
    await press("Open settings");
    expect(settingsOpened.times).toBe(1);
  });

  it("answers a card on a phone with a PIN and no strong biometric", async () => {
    // The shell takes the PIN for an Inbox answer, not for a risky approval (HAL-19060).
    const ownerCheck = () => Promise.resolve({ approval: false, answer: true });
    const { scene } = await mountInbox([item()], { ownerCheck });
    expect(scene.client.view().ownerCheck).toBe("unavailable");
    await open("Ship phase 2 now?");
    expect(text()).not.toContain(noScreenLock);
    await press("Today");
    expect(scene.tunnel.sentOf("msg-answer")).toHaveLength(1);
  });

  it.each([true, false])(
    "keeps answers off with no screen-lock line until the owner check answers, then %s",
    async (screenLock) => {
      let answerCheck: (ready: OwnerCheckReady) => void = () => undefined;
      const ownerCheck = () =>
        new Promise<OwnerCheckReady>((resolve) => {
          answerCheck = resolve;
        });
      const { scene } = await mountInbox([item()], { ownerCheck });
      await open("Ship phase 2 now?");
      expect(text()).not.toContain(noScreenLock);
      expect(button("Today").getAttribute("aria-disabled")).toBe("true");
      await press("Today");
      expect(scene.tunnel.sentOf("msg-answer")).toEqual([]);

      await step(() => answerCheck({ approval: screenLock, answer: screenLock }));
      expect(text().includes(noScreenLock)).toBe(!screenLock);
      expect(button("Today").getAttribute("aria-disabled") === "true").toBe(!screenLock);
    },
  );

  it("says nothing is waiting when the Inbox is empty", async () => {
    await mountInbox([
      item({
        state: {
          kind: "answered",
          by: { kind: "me" },
          answer: { kind: "reply", text: "Yes" },
          answeredAt,
        },
      }),
    ]);
    expect(text()).toContain("Nothing is waiting for you");
    expect(text()).toContain("Questions and approvals from your agents show up here.");
  });
});

/** Whether `first` comes before `second` in the document. */
const above = (first: Element, second: Element) =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

/** The innermost element that says `words` and nothing else. */
function holding(words: string): Element {
  const found = [...document.querySelectorAll("p, div, span")]
    .filter((each) => each.textContent === words)
    .at(-1);
  if (found === undefined) throw new Error(`Nothing says ${words}`);
  return found;
}

/** The icon of the Callout that says `line`: the nearest box round the line that holds one. */
function calloutIcon(line: string): string | undefined {
  let box: Element | null = holding(line);
  while (box !== null && box.querySelector("svg") === null) box = box.parentElement;
  return box?.querySelector("svg")?.outerHTML;
}

const planned = item({
  question: "Ship phase 2 now?\nThe tests are green.",
  project: { id: "apps", name: "Halonic apps" },
});

const opsProject = { id: "ops", name: "Ops" };

/** The project chips' words, in their order. */
const chips = () =>
  [...document.querySelectorAll('[role="radiogroup"] label')].map((chip) => chip.textContent);

/** Picks the project chip that says `name`. */
async function pick(name: string): Promise<void> {
  const chip = [...document.querySelectorAll('[role="radiogroup"] label')].find(
    (each) => each.textContent === name,
  );
  await step(() => chip?.querySelector("input")?.click());
}

/** The titles of the rows the list shows, of the three cards the chip tests mount. */
const rowTitles = () =>
  ["Ship phase 2 now?", "Restart the queue?", "Hire a designer?"].filter((title) =>
    [...document.querySelectorAll("li > button")].some((each) =>
      each.textContent?.startsWith(title),
    ),
  );

verifies("remote.phone-inbox-parts", () => {
  it("shows each card as a flat row: its title, who asks and its wait", async () => {
    await mountInbox([planned, hire]);
    const shown = row("Ship phase 2 now?");
    expect(shown.textContent).toMatch(/^Ship phase 2 now\?Chief asks · Halonic appsWaiting \d/);
    expect(shown.textContent).not.toContain("The tests are green.");
    expect(shown.closest("li")?.className).toContain("border-b border-border");
    expect(row("Hire a designer?").querySelectorAll("svg")).toHaveLength(2);
  });

  it("heads the card with Needs you and its wait, then its title and who asks, under a labelled Back", async () => {
    await mountInbox([planned]);
    await open("Ship phase 2 now?");
    expect(button("Inbox").textContent?.trim()).toBe("Inbox");
    expect(document.querySelector("h2")?.textContent).toBe("Ship phase 2 now?");
    expect(above(holding("Needs you"), document.querySelector("h2") as Element)).toBe(true);
    expect(holding("Chief asks · Halonic apps")).toBeDefined();
    expect(holding("The tests are green.")).toBeDefined();
  });

  it("fills the first option and leaves the others secondary", async () => {
    await mountInbox([item()]);
    await open("Ship phase 2 now?");
    expect(button("Today").className).toContain("bg-primary");
    expect(button("Later").className).not.toContain("bg-primary");
  });

  it("filters the list by the picked project chip, No project keeping the cards of none", async () => {
    const ops = item({ id: "i-ops", question: "Restart the queue?", project: opsProject });
    await mountInbox([planned, ops, hire]);
    expect(chips()).toEqual(["All", "Halonic apps", "Ops", "No project"]);
    expect(heading()).toBe("Needs you, 3 waiting");
    await pick("Halonic apps");
    expect(rowTitles()).toEqual(["Ship phase 2 now?"]);
    expect(heading()).toBe("Needs you, 1 waiting");
    await pick("No project");
    expect(rowTitles()).toEqual(["Hire a designer?"]);
    await pick("All");
    expect(rowTitles()).toHaveLength(3);
  });

  it("shows no chips when no card has a project", async () => {
    await mountInbox([item(), hire]);
    expect(document.querySelector('[role="radiogroup"]')).toBeNull();
  });

  it("keeps the picked chip after opening a card and going Back", async () => {
    const ops = item({ id: "i-ops", question: "Restart the queue?", project: opsProject });
    await mountInbox([planned, ops, hire]);
    await pick("Ops");
    await open("Restart the queue?");
    await press("Inbox");
    expect(rowTitles()).toEqual(["Restart the queue?"]);
    expect(heading()).toBe("Needs you, 1 waiting");
  });

  it.each([
    ["the others still wait", [planned, hire]],
    ["the list is empty", []],
  ])(
    "goes back to All for good when the picked chip's last card leaves and %s",
    async (_, left) => {
      const ops = item({ id: "i-ops", question: "Restart the queue?", project: opsProject });
      const { scene } = await mountInbox([planned, ops, hire]);
      await pick("Ops");
      await reread(scene, left);
      // The project's next card doesn't narrow the list again without a tap.
      await reread(scene, [planned, ops, hire]);
      expect(rowTitles()).toHaveLength(3);
      expect(heading()).toBe("Needs you, 3 waiting");
    },
  );

  it("offers Reply next to the options, which opens the reply box", async () => {
    await mountInbox([item()]);
    await open("Ship phase 2 now?");
    expect(document.querySelector("textarea")).toBeNull();
    expect(button("Reply").className).not.toContain("bg-primary");
    await press("Reply");
    const box = document.querySelector("textarea");
    expect(box?.getAttribute("aria-label")).toBe("Reply");
    expect(document.activeElement).toBe(box);
    expect(button("Today").className).toContain("bg-primary");
    expect(button("Reply").className).not.toContain("bg-primary");
  });

  it("marks the Callout with the Wi-Fi icon while the computer isn't answering", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await step(() => scene.tunnel.status("unreachable"));
    const wifi = renderToStaticMarkup(<WifiIcon />);
    expect(calloutIcon(waitForComputerToAnswer(SCENE_COMPUTER))).toBe(wifi);
    await step(() => scene.tunnel.status("phoneOffline"));
    expect(calloutIcon(RECONNECT_TO_ANSWER)).toBe(wifi);
  });

  it("keeps the Callout's info icon on the update line, the connection being fine", async () => {
    const scene = new GatewayScene(() => Promise.resolve({ approval: true, answer: true }));
    scenes.push(scene);
    const view = {
      ...scene.client.view(),
      canAnswer: false,
      offReason: UPDATE_TO_ANSWER,
      updateNeeded: true,
    };
    render(
      <PhoneInbox
        items={[item()]}
        view={view}
        messaging={scene.client.messaging}
        computer={SCENE_COMPUTER}
        onOpenSettings={() => undefined}
      />,
    );
    await open("Ship phase 2 now?");
    expect(calloutIcon(UPDATE_TO_ANSWER)).toBe(renderToStaticMarkup(<InfoIcon />));
  });

  it("says why the answers are off in a Callout above them, Open settings in it", async () => {
    await mountInbox([item()], { screenLock: false });
    await open("Ship phase 2 now?");
    const callout = holding(noScreenLock);
    expect(above(callout, button("Today"))).toBe(true);
    // One box holds the line and Open settings, and none of the options.
    const boxes = [...document.querySelectorAll("div")].filter(
      (box) =>
        box.contains(callout) &&
        box.contains(button("Open settings")) &&
        !box.contains(button("Today")),
    );
    expect(boxes.length).toBeGreaterThan(0);
  });

  it("keeps the options after an answer, turned off, under You chose", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await press("Today");
    await result(scene, { outcome: "answered", answeredAt });
    const chose = document.querySelector('[role="status"]') as Element;
    expect(chose.textContent).toBe(`You chose: Today · ${timeOf(answeredAt)}`);
    for (const option of ["Today", "Later"]) {
      expect(button(option).getAttribute("aria-disabled")).toBe("true");
      expect(above(chose, button(option))).toBe(true);
    }
    expect(above(button("Later"), button("Next"))).toBe(true);
  });

  it("shows the skeleton only after a moment, and says it is loading", () => {
    vi.useFakeTimers();
    try {
      const scene = new GatewayScene(() => Promise.resolve({ approval: true, answer: true }));
      scenes.push(scene);
      const inbox = (
        <PhoneInbox
          items={undefined}
          view={scene.client.view()}
          messaging={scene.client.messaging}
          computer={SCENE_COMPUTER}
          onOpenSettings={() => undefined}
        />
      );
      render(inbox);
      expect(text()).toBe("Loading the Inbox");
      act(() => vi.advanceTimersByTime(SKELETON_AFTER_MS - 1));
      expect(document.querySelectorAll(".bg-surface-muted")).toHaveLength(0);
      act(() => vi.advanceTimersByTime(1));
      expect(text()).toBe("Loading the Inbox");
      expect(document.querySelectorAll(".bg-surface-muted").length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

verifies("remote.phone-inbox-closed", () => {
  it("settles a card that closed before the answer got there, its options turned off", async () => {
    const { scene } = await mountInbox([item()]);
    await open("Ship phase 2 now?");
    await press("Today");
    await result(scene, { outcome: "closed", reason: "expired", closedAt: answeredAt });
    expect(text()).toContain(`Expired · ${timeOf(answeredAt)}`);
    expect(text()).not.toContain("Answer this on your computer");
    for (const option of ["Today", "Later"]) {
      expect(button(option).getAttribute("aria-disabled")).toBe("true");
    }
    await press("Next");
    expect(text()).toContain("Needs you");
  });
});
