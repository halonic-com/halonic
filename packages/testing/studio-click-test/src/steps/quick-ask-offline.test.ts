import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { quickAskParts, quickAskTextarea } from "./quick-ask-look.ts";
import {
  lostSource,
  offlineParts,
  offlineQuestion,
  quickAskOffline,
  showBoxScript,
} from "./quick-ask-offline.ts";

const source = "Paperclip · Acme Click Test";
const canClose = "You can close this. The answer comes to your chat with Acme Clicky.";
const answerComes = "The answer will still show up in your chat with Acme Clicky.";
// The app's Light values, the theme the runner draws: amber text differs from the amber fill.
const amberFill = "rgb(217, 119, 6)";
const amberText = "rgb(180, 83, 9)";
const muted = "rgba(0, 0, 0, 0.66)";

/** How the fake box differs from the app's, for one test. */
interface Breaks {
  /** The box doesn't draw, even once its page hears the focus event. */
  readonly neverDraws?: boolean;
  /** "You can close this" stays under the lost line. */
  readonly canCloseStays?: boolean;
  /** The lost line never shows. */
  readonly neverLost?: boolean;
  /** The lost line names a source other than Paperclip. */
  readonly lostOtherSource?: boolean;
  /** The lost line has no amber dot. */
  readonly noLostDot?: boolean;
  /** The hint row doesn't say "{source} is offline". */
  readonly noHintText?: boolean;
  /** The hint row has no amber dot. */
  readonly noHintDot?: boolean;
  /** The hint row says the source is offline only this many ms after the lost line shows. */
  readonly hintAfterMs?: number;
  /** The lost line stays once Paperclip is back. */
  readonly lostStays?: boolean;
  /** Tab opens no picker. */
  readonly noPicker?: boolean;
  /** The picker's Offline is drawn in amber text, as before #7109. */
  readonly amberWord?: boolean;
  /** The picker's row says what the agent does instead of Offline. */
  readonly noPickerOffline?: boolean;
  /** The picker's Offline has no amber dot. */
  readonly noPickerDot?: boolean;
}

/** The parts the fake draws while Paperclip is gone, without the ones a test breaks. */
function offlineElements(breaks: Breaks): string[] {
  const parts: string[] = [offlineParts.lostLine];
  if (breaks.noLostDot !== true) parts.push(offlineParts.lostDot);
  if (breaks.noHintDot !== true) parts.push(offlineParts.hintDot);
  return parts;
}

/** The box's text while Paperclip is gone. */
function offlineText(breaks: Breaks): string {
  const named = breaks.lostOtherSource === true ? "Acme Cloud" : source;
  const under = breaks.canCloseStays === true ? ` ${canClose}` : "";
  const hint = breaks.noHintText === true ? "" : ` ${named} is offline`;
  return `${offlineQuestion} Lost the connection to ${named}. ${answerComes}${under}${hint}`;
}

/** Tab draws the picker and the seeded agent's row, as the box does, less what a test breaks. */
function openPicker(studio: FakeStudio, breaks: Breaks): void {
  if (breaks.noPicker === true) return;
  studio.elements.set(offlineParts.picker, 1);
  if (breaks.noPickerOffline === true) return;
  studio.elements.set(offlineParts.offlineWord, 1);
  if (breaks.noPickerDot !== true) studio.elements.set(offlineParts.offlineDot, 1);
}

/**
 * A fake Studio whose `ask` window draws quick ask: as on the runner, the box draws only once its
 * hidden-then-shown page hears the focus event; asking shows "You can close this", and Paperclip
 * going and coming back swaps the lost line and the offline hint in and out, as the box does.
 */
function withAskBox(breaks: Breaks = {}): { studio: FakeStudio; context: StepContext } {
  const studio = fakeStudio();
  const ask = { text: "", buttons: new Map<string, () => void>() };
  studio.windows.set("ask", ask);
  // As the box's send() does: Enter sends nothing until the agents are read and the chip shows.
  ask.buttons.set(keys.enter, () => {
    if (!studio.elements.has(quickAskParts.chip)) return;
    ask.text = `${offlineQuestion} ${canClose}`;
  });
  ask.buttons.set(keys.tab, () => openPicker(studio, breaks));
  ask.buttons.set(keys.escape, () => studio.elements.delete(offlineParts.picker));
  const wordColour = breaks.amberWord === true ? amberText : muted;
  studio.styles.set(`${offlineParts.offlineWord} color`, wordColour);
  studio.styles.set(`${offlineParts.offlineDot} background-color`, amberFill);
  studio.styles.set(`${offlineParts.groupLabel} color`, muted);
  // As the box does: it reads the agents for the hint apart from the answer's read. The time since
  // the lost line showed adds up the step's sleeps, so a late hint lands by time, not by read.
  let msSinceLost: number | undefined;
  const offline = () => {
    if (breaks.neverLost === true) return;
    const late = breaks.hintAfterMs !== undefined;
    const now = late ? { ...breaks, noHintText: true, noHintDot: true } : breaks;
    ask.text = offlineText(now);
    for (const part of offlineElements(now)) studio.elements.set(part, 1);
    if (late) msSinceLost = 0;
  };
  const hintLandsByNow = () => {
    if (msSinceLost === undefined || msSinceLost < (breaks.hintAfterMs ?? 0)) return;
    msSinceLost = undefined;
    ask.text = offlineText(breaks);
    studio.elements.set(offlineParts.hintDot, 1);
  };
  const online = () => {
    msSinceLost = undefined;
    if (breaks.lostStays === true) return;
    ask.text = `${offlineQuestion} ${canClose}`;
    for (const part of [offlineParts.lostLine, offlineParts.lostDot, offlineParts.hintDot]) {
      studio.elements.delete(part);
    }
  };
  const { driver } = studio.context;
  let focused = false;
  const context: StepContext = {
    ...studio.context,
    sleep: async (ms) => {
      if (msSinceLost !== undefined) msSinceLost += ms;
      return studio.context.sleep(ms);
    },
    driver: {
      ...driver,
      runAsync: async (script, args) => {
        if (script === showBoxScript && breaks.neverDraws !== true) {
          focused = true;
          studio.elements.set(quickAskTextarea, 1);
        }
        return driver.runAsync(script, args);
      },
      // The agents come after the box draws: the chip shows on the first read after the focus.
      count: async (xpath) => {
        if (xpath === quickAskParts.chip && focused) studio.elements.set(quickAskParts.chip, 1);
        return driver.count(xpath);
      },
      pageText: async () => {
        hintLandsByNow();
        return driver.pageText();
      },
      // As WebDriver does: typing into a text box the page hasn't drawn fails.
      type: async (xpath, text) => {
        if ((await driver.count(xpath)) === 0) throw new Error(`no such element: ${xpath}`);
        return driver.type(xpath, text);
      },
    },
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

    it("waits for the hint row when it says the source is offline 20 s after the lost line", async () => {
      const { context } = withAskBox({ hintAfterMs: 20_000 });
      await expect(quickAskOffline.run(context)).resolves.toEqual({ passed: true });
    });

    it("fails as NO_OFFLINE_HINT when the hint row comes 40 s after the lost line", async () => {
      const { studio, context } = withAskBox({ hintAfterMs: 40_000 });
      await expect(quickAskOffline.run(context)).resolves.toMatchObject({
        passed: false,
        code: "NO_OFFLINE_HINT",
      });
      expect(studio.reachability).toEqual([false, true]);
    });

    it("fails as NO_OFFLINE_HINT, saying what the box shows, when the hint never comes", async () => {
      const { studio, context } = withAskBox({ noHintText: true });
      const outcome = await quickAskOffline.run(context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_OFFLINE_HINT" });
      expect(outcome.note).toContain(`"${source} is offline"`);
      expect(outcome.note).toContain(`Last: ${offlineQuestion} Lost the connection to ${source}.`);
      expect(studio.reachability).toEqual([false, true]);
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

    it("fails as OFFLINE_WORD_NOT_MUTED when the picker draws Offline in amber text", async () => {
      const { context } = withAskBox({ amberWord: true });
      await expect(quickAskOffline.run(context)).resolves.toEqual({
        passed: false,
        code: "OFFLINE_WORD_NOT_MUTED",
        note: `Offline in the picker is drawn in ${amberText}, not the group label's ${muted}.`,
      });
    });

    it.each([
      ["the lost line names another source", { lostOtherSource: true }, "NO_LOST_LINE"],
      ["the hint row doesn't say the source is offline", { noHintText: true }, "NO_OFFLINE_HINT"],
      ["the hint row has no amber dot", { noHintDot: true }, "NO_OFFLINE_HINT"],
      ["the lost line has no amber dot", { noLostDot: true }, "NO_LOST_DOT"],
      ["Tab opens no picker", { noPicker: true }, "NO_PICKER"],
      ["the picker's Offline has no amber dot", { noPickerDot: true }, "NO_PICKER_OFFLINE"],
    ] satisfies [string, Breaks, string][])(
      "fails when %s, and gives Paperclip back",
      async (_case, breaks, code) => {
        const { studio, context } = withAskBox(breaks);
        await expect(quickAskOffline.run(context)).resolves.toMatchObject({ passed: false, code });
        expect(studio.reachability).toEqual([false, true]);
      },
    );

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

    it("fails as NO_BOX, asking nothing, when the box doesn't draw after the focus event", async () => {
      const { studio, context } = withAskBox({ neverDraws: true });
      await expect(quickAskOffline.run(context)).resolves.toMatchObject({
        passed: false,
        code: "NO_BOX",
      });
      expect(studio.scriptBodies).toEqual([showBoxScript]);
      expect(studio.typed).toEqual([]);
      expect(studio.reachability).toEqual([]);
    });

    it("fails as NO_WINDOW when no ask window shows", async () => {
      await expect(quickAskOffline.run(fakeStudio().context)).resolves.toMatchObject({
        passed: false,
        code: "NO_WINDOW",
      });
    });

    it("reads the source from the lost line", () => {
      expect(lostSource(`Chief Lost the connection to ${source}. ${answerComes}`)).toBe(source);
      expect(lostSource(canClose)).toBeUndefined();
    });
  });
});
