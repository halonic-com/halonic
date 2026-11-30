import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { quickAskParts } from "./quick-ask-look.ts";
import { lostSource, offlineParts, offlineQuestion, quickAskOffline } from "./quick-ask-offline.ts";

const source = "Paperclip · Acme Click Test";
const canClose = "You can close this. The answer comes to your chat with Acme Clicky.";
const lostLine = `Lost the connection to ${source}. The answer will still show up in your chat with Acme Clicky.`;
const hint = `${source} is offline`;
const amber = "rgb(217, 119, 6)";
const muted = "rgb(100, 106, 115)";

/** How the fake box differs from the app's, for one test. */
interface Breaks {
  /** "You can close this" stays under the lost line. */
  readonly canCloseStays?: boolean;
  /** The lost line never shows. */
  readonly neverLost?: boolean;
  /** The lost line stays once Paperclip is back. */
  readonly lostStays?: boolean;
  /** The picker's Offline is drawn in the dot's amber. */
  readonly amberWord?: boolean;
  /** The picker's row says what the agent does instead of Offline. */
  readonly noPickerOffline?: boolean;
}

/**
 * A fake Studio whose `ask` window draws quick ask: asking shows "You can close this", and Paperclip
 * going and coming back swaps the lost line and the offline hint in and out, as the box does.
 */
function withAskBox(breaks: Breaks = {}): { studio: FakeStudio; context: StepContext } {
  const studio = fakeStudio();
  const ask = { text: "", buttons: new Map<string, () => void>() };
  studio.windows.set("ask", ask);
  studio.elements.set(quickAskParts.chip, 1);
  ask.buttons.set(keys.enter, () => {
    ask.text = `${offlineQuestion} ${canClose}`;
  });
  ask.buttons.set(keys.tab, () => {
    studio.elements.set(offlineParts.picker, 1);
    if (breaks.noPickerOffline === true) return;
    studio.elements.set(offlineParts.offlineWord, 1);
    studio.elements.set(offlineParts.offlineDot, 1);
  });
  ask.buttons.set(keys.escape, () => studio.elements.delete(offlineParts.picker));
  studio.styles.set(`${offlineParts.offlineWord} color`, breaks.amberWord === true ? amber : muted);
  studio.styles.set(`${offlineParts.offlineDot} background-color`, amber);
  const offline = () => {
    if (breaks.neverLost === true) return;
    const under = breaks.canCloseStays === true ? ` ${canClose}` : "";
    ask.text = `${offlineQuestion} ${lostLine}${under} ${hint}`;
    for (const part of [offlineParts.lostLine, offlineParts.lostDot, offlineParts.hintDot]) {
      studio.elements.set(part, 1);
    }
  };
  const online = () => {
    if (breaks.lostStays === true) return;
    ask.text = `${offlineQuestion} ${canClose}`;
    for (const part of [offlineParts.lostLine, offlineParts.lostDot, offlineParts.hintDot]) {
      studio.elements.delete(part);
    }
  };
  const context: StepContext = {
    ...studio.context,
    setPaperclipReachable: (reachable) => {
      studio.reachability.push(reachable);
      if (reachable) online();
      else offline();
    },
  };
  return { studio, context };
}

verifies("studio-click-test.quick-ask-offline", () => {
  describe("quick ask while Paperclip can't be reached", () => {
    it("comes straight after the box's look step and needs Connect Paperclip", () => {
      const ids = clickTestSteps.map((step) => step.id);
      expect(ids[ids.indexOf("quick-ask-look") + 1]).toBe("quick-ask-offline");
      expect(quickAskOffline.needs).toEqual(["connect-paperclip"]);
    });

    it("passes on the lost line alone, the hint, Offline in the picker, and the way back", async () => {
      const { studio, context } = withAskBox();
      await expect(quickAskOffline.run(context)).resolves.toEqual({ passed: true });
      expect(studio.shortcuts).toEqual(["Halonic --app ask"]);
      expect(studio.typed).toEqual([offlineQuestion]);
      expect(studio.clicks).toEqual([keys.enter, keys.tab, keys.escape, keys.escape]);
      expect(studio.reachability).toEqual([false, true]);
      expect(studio.current).toBe("main");
    });

    it("fails as LOST_LINE_NOT_ALONE when You can close this stays under the lost line", async () => {
      const { studio, context } = withAskBox({ canCloseStays: true });
      await expect(quickAskOffline.run(context)).resolves.toMatchObject({
        passed: false,
        code: "LOST_LINE_NOT_ALONE",
      });
      expect(studio.reachability).toEqual([false, true]);
    });

    it("fails as NO_LOST_LINE and gives Paperclip back when the working line stays", async () => {
      const { studio, context } = withAskBox({ neverLost: true });
      await expect(quickAskOffline.run(context)).resolves.toMatchObject({
        passed: false,
        code: "NO_LOST_LINE",
      });
      expect(studio.reachability).toEqual([false, true]);
    });

    it("fails as OFFLINE_WORD_AMBER when the picker draws Offline in the dot's amber", async () => {
      const { context } = withAskBox({ amberWord: true });
      await expect(quickAskOffline.run(context)).resolves.toEqual({
        passed: false,
        code: "OFFLINE_WORD_AMBER",
        note: `Offline in the picker is drawn in the dot's amber, ${amber}.`,
      });
    });

    it("fails as NO_PICKER_OFFLINE when the seeded agent's row doesn't say Offline", async () => {
      const { context } = withAskBox({ noPickerOffline: true });
      await expect(quickAskOffline.run(context)).resolves.toMatchObject({
        passed: false,
        code: "NO_PICKER_OFFLINE",
      });
    });

    it("fails as LOST_LINE_STAYED when the lost line stays with Paperclip back", async () => {
      const { context } = withAskBox({ lostStays: true });
      await expect(quickAskOffline.run(context)).resolves.toMatchObject({
        passed: false,
        code: "LOST_LINE_STAYED",
      });
    });

    it("fails as NOT_ASKED, leaving Paperclip reachable, when the question never waits", async () => {
      const { studio, context } = withAskBox();
      studio.windows.get("ask")?.buttons.set(keys.enter, () => undefined);
      await expect(quickAskOffline.run(context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_ASKED",
      });
      expect(studio.reachability).toEqual([]);
    });

    it("fails as NO_WINDOW when no ask window shows", async () => {
      await expect(quickAskOffline.run(fakeStudio().context)).resolves.toMatchObject({
        passed: false,
        code: "NO_WINDOW",
      });
    });

    it("reads the source from the lost line", () => {
      expect(lostSource(`Chief ${lostLine}`)).toBe(source);
      expect(lostSource(canClose)).toBeUndefined();
    });
  });
});
