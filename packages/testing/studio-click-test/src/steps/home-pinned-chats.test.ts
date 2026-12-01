import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { runSteps, type Step } from "../runner.ts";
import { clickTestSteps } from "../steps.ts";
import {
  homeChatMenu,
  homeChatRow,
  homePinnedChats,
  homePinnedParts,
  pinnedAt,
  pinnedChatTitles,
  pinnedRowOf,
  pinOrder,
} from "./home-pinned-chats.ts";

/** What a fourth pin does: the app's answer, or one of the ways it can go wrong. */
type FourthPin = "keeps three" | "adds it" | "replaces the oldest" | "unpins one";

/** What differs from a healthy Home: the tests below each break one part. */
interface HomeOptions {
  /** Pin chat puts the chat last under "Pinned" rather than first. */
  readonly pinsLast?: boolean;
  /** Under the newest pin, Home sorts the others newest chat first, not last pinned first. */
  readonly restNewestFirst?: boolean;
  /** Chats pinned before the step, such as a run before it left. */
  readonly pinnedBefore?: readonly string[];
  /** What a fourth pin does. */
  readonly fourthPin?: FourthPin;
  /** A fourth pin shows "You can pin up to 3 chats.". */
  readonly saysFull?: boolean;
  /** A sent chat joins the list. */
  readonly listsSent?: boolean;
  /** The buttons and parts Home doesn't draw. */
  readonly missing?: readonly ("Home" | "New chat" | "draft box" | "Send" | "Pin chat")[];
}

/** Home's list column and its open chat, answering the step's clicks as the app does. */
function homeWith(options: HomeOptions = {}): FakeStudio {
  const { fourthPin = "keeps three", saysFull = true, listsSent = true, missing = [] } = options;
  const studio = fakeStudio("Acme Home");
  const pins = [...(options.pinnedBefore ?? [])];
  let typed = "";
  let open: string | undefined;
  const drawn = new Set<string>();
  const draw = () => {
    for (const xpath of drawn) studio.elements.delete(xpath);
    drawn.clear();
    const shown = new Map<string, number>([[homePinnedParts.pinnedRows, pins.length]]);
    for (const [index, title] of pins.entries()) {
      shown.set(pinnedAt(index + 1, title), 1);
      shown.set(pinnedRowOf(title), 1);
    }
    for (const [xpath, count] of shown) {
      studio.elements.set(xpath, count);
      drawn.add(xpath);
    }
  };
  const pin = (title: string) => {
    if (options.pinsLast) pins.push(title);
    else pins.unshift(title);
    if (!options.restNewestFirst) return;
    const startOrder: readonly string[] = pinnedChatTitles;
    const rest = pins
      .splice(1)
      .sort((left, right) => startOrder.indexOf(right) - startOrder.indexOf(left));
    pins.push(...rest);
  };
  const pinFourth = (title: string) => {
    if (saysFull) studio.elements.set(homePinnedParts.pinsFull, 1);
    if (fourthPin === "adds it") pins.unshift(title);
    if (fourthPin === "replaces the oldest") pins.splice(-1, 1, title);
    if (fourthPin === "unpins one") pins.pop();
  };
  const isMissing = (part: string) => (missing as readonly string[]).includes(part);
  const drawButton = (name: string, press?: () => void) => {
    if (!isMissing(name)) button(studio, "main", name, press);
  };
  drawButton("Home");
  drawButton("New chat", () => {
    if (!isMissing("draft box")) studio.elements.set(homePinnedParts.draftBox, 1);
  });
  studio.onType.set(homePinnedParts.draftBox, () => {
    typed = studio.typed.at(-1) ?? "";
  });
  drawButton("Send", () => {
    if (!listsSent) return;
    const title = typed;
    studio.elements.set(homeChatRow(title), 1);
    button(studio, "main", title, () => {
      open = title;
    });
  });
  for (const title of pinnedChatTitles) button(studio, "main", homeChatMenu(title));
  drawButton("Pin chat", () => {
    if (open === undefined) return;
    if (pins.length >= 3) pinFourth(open);
    else pin(open);
    draw();
  });
  draw();
  return studio;
}

/** The step's outcome on a Home with `options`. */
function runOn(options: HomeOptions) {
  return homePinnedChats.run(homeWith(options).context);
}

verifies("studio-click-test.home-pinned-chats-step", () => {
  describe("homePinnedChats", () => {
    it("passes three pinned, the last first, and a fourth that says up to 3", async () => {
      const studio = homeWith();
      const outcome = await homePinnedChats.run(studio.context);
      expect(outcome).toMatchObject({ passed: true });
      expect(outcome.passed && outcome.screenshot).toBeInstanceOf(Uint8Array);
      expect(studio.typed).toEqual([...pinnedChatTitles]);
      // The pins and the screenshot happen in the wide window, which gets its size back after.
      expect(studio.resizes[0]).toEqual({ width: 1280, height: 800 });
    });

    it("pins in an order that differs from the order it starts the chats", () => {
      expect(pinOrder).not.toEqual(pinnedChatTitles.slice(0, 3));
      expect(pinOrder).not.toEqual(pinnedChatTitles.slice(0, 3).reverse());
    });

    it("fails as NOT_PINNED_FIRST when Pin chat puts the chat last", async () => {
      await expect(runOn({ pinsLast: true })).resolves.toMatchObject({
        passed: false,
        code: "NOT_PINNED_FIRST",
      });
    });

    it("fails as PINS_OUT_OF_ORDER when the earlier pins sort newest chat first", async () => {
      await expect(runOn({ restNewestFirst: true })).resolves.toMatchObject({
        passed: false,
        code: "PINS_OUT_OF_ORDER",
      });
    });

    it("fails as PINS_OUT_OF_ORDER when Pinned holds more than the three", async () => {
      await expect(
        runOn({ pinnedBefore: ["Acme old pin"], fourthPin: "adds it" }),
      ).resolves.toMatchObject({
        passed: false,
        code: "PINS_OUT_OF_ORDER",
      });
    });

    it("fails as NO_PINS_FULL when a fourth pin shows no message", async () => {
      await expect(runOn({ saysFull: false })).resolves.toMatchObject({
        passed: false,
        code: "NO_PINS_FULL",
      });
    });

    it("fails as FOURTH_PINNED when a fourth pin replaces one of the three", async () => {
      await expect(runOn({ fourthPin: "replaces the oldest" })).resolves.toMatchObject({
        passed: false,
        code: "FOURTH_PINNED",
      });
    });

    it("fails as FOURTH_PINNED when a fourth pin unpins one of the three", async () => {
      await expect(runOn({ fourthPin: "unpins one" })).resolves.toMatchObject({
        passed: false,
        code: "FOURTH_PINNED",
      });
    });

    it("fails as FOURTH_PINNED when a fourth pin is kept with the three", async () => {
      await expect(runOn({ fourthPin: "adds it" })).resolves.toMatchObject({
        passed: false,
        code: "FOURTH_PINNED",
      });
    });

    it("fails as CHAT_NOT_LISTED when a sent chat isn't listed", async () => {
      await expect(runOn({ listsSent: false })).resolves.toMatchObject({
        passed: false,
        code: "CHAT_NOT_LISTED",
      });
    });

    it.each([
      ["Home", "NO_HOME"],
      ["New chat", "NO_NEW_CHAT"],
      ["draft box", "NO_CHAT_BOX"],
      ["Send", "NO_SEND"],
      ["Pin chat", "NO_PIN_CHAT"],
    ] as const)("fails when Home draws no %s, as %s", async (part, code) => {
      await expect(runOn({ missing: [part] })).resolves.toMatchObject({ passed: false, code });
    });

    it("is in the click test's steps", () => {
      expect(clickTestSteps).toContain(homePinnedChats);
    });
  });

  describe("runSteps", () => {
    it("keeps the screenshot a passing step took itself", async () => {
      const own = new Uint8Array([1, 2, 3]);
      const step: Step = {
        id: "own-shot",
        title: "A step with its own screenshot",
        requirements: ["acme.own-shot"],
        run: async () => ({ passed: true, screenshot: own }),
      };
      const saved: Uint8Array[] = [];
      await runSteps(
        [step],
        fakeStudio().context,
        async (_name, png) => {
          saved.push(png);
        },
        async () => fakeStudio().context,
      );
      expect(saved).toEqual([own]);
    });
  });
});
