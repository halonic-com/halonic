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
} from "./home-pinned-chats.ts";

/** What differs from a healthy Home: the tests below each break one part. */
interface HomeOptions {
  /** Pin chat puts the chat last under "Pinned" rather than first. */
  readonly pinsLast?: boolean;
  /** Chats pinned before the step, such as a run before it left. */
  readonly pinnedBefore?: readonly string[];
  /** Home keeps no more than 3 pins; false pins a fourth too. */
  readonly keepsThree?: boolean;
  /** A fourth pin shows "You can pin up to 3 chats.". */
  readonly saysFull?: boolean;
  /** A sent chat joins the list. */
  readonly listsSent?: boolean;
}

/** Home's list column and its open chat, answering the step's clicks as the app does. */
function homeWith(options: HomeOptions = {}): FakeStudio {
  const { pinsLast = false, keepsThree = true, saysFull = true, listsSent = true } = options;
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
  button(studio, "main", "Home");
  button(studio, "main", "New chat", () => studio.elements.set(homePinnedParts.box, 1));
  studio.onType.set(homePinnedParts.box, () => {
    typed = studio.typed.at(-1) ?? "";
  });
  button(studio, "main", "Send", () => {
    if (!listsSent) return;
    const title = typed;
    studio.elements.set(homeChatRow(title), 1);
    button(studio, "main", title, () => {
      open = title;
    });
  });
  for (const title of pinnedChatTitles) button(studio, "main", homeChatMenu(title));
  button(studio, "main", "Pin chat", () => {
    if (open === undefined) return;
    if (pins.length >= 3 && keepsThree) {
      if (saysFull) studio.elements.set(homePinnedParts.pinsFull, 1);
    } else if (pinsLast) pins.push(open);
    else pins.unshift(open);
    draw();
  });
  draw();
  return studio;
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

    it("fails as NOT_PINNED_FIRST when Pin chat puts the chat last", async () => {
      await expect(
        homePinnedChats.run(homeWith({ pinsLast: true }).context),
      ).resolves.toMatchObject({ passed: false, code: "NOT_PINNED_FIRST" });
    });

    it("fails as PINS_OUT_OF_ORDER when Pinned holds more than the three", async () => {
      await expect(
        homePinnedChats.run(
          homeWith({ pinnedBefore: ["Acme old pin"], keepsThree: false }).context,
        ),
      ).resolves.toMatchObject({ passed: false, code: "PINS_OUT_OF_ORDER" });
    });

    it("fails as NO_PINS_FULL when a fourth pin shows no message", async () => {
      await expect(
        homePinnedChats.run(homeWith({ saysFull: false }).context),
      ).resolves.toMatchObject({ passed: false, code: "NO_PINS_FULL" });
    });

    it("fails as FOURTH_PINNED when a fourth pin is kept", async () => {
      const studio = homeWith({ keepsThree: false });
      // The message shows, but the fourth is pinned anyway.
      studio.elements.set(homePinnedParts.pinsFull, 1);
      await expect(homePinnedChats.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "FOURTH_PINNED",
      });
    });

    it("fails as CHAT_NOT_LISTED when a sent chat isn't listed", async () => {
      await expect(
        homePinnedChats.run(homeWith({ listsSent: false }).context),
      ).resolves.toMatchObject({ passed: false, code: "CHAT_NOT_LISTED" });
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
