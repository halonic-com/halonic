import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickWhenShown, lastWords, missingParts, waitForText } from "../screen.ts";
import type { WindowSize } from "../webdriver.ts";
import { basicsText, screenText } from "../words.ts";
import { onWelcome } from "./focus-ring.ts";
import { closeDialogs, openDemo, openDialog } from "./open-demo.ts";
import { inSizedWindow, inWideWindow, type WindowSizing } from "./wide-window.ts";

/** A phone-wide window, as the first-run flow check walked it (HAL-22363). */
export const phoneWindow: WindowSize = { width: 390, height: 800 };

/** Below 600px wide Studio shows its phone layout (`shell.layout-points`). */
export const phoneSizing: WindowSizing = {
  size: phoneWindow,
  fits: (size) => size.width < 600,
  code: "NO_PHONE_WINDOW",
  unfit: "too wide for the phone layout",
};

/** How long the demo may take to show its page, and the bar its ways out. */
const showWaitMs = 30_000;

/** The page's key of the first run's one state on this device (`first-run-device.ts`). */
const resetFirstRunScript = `const done = arguments[arguments.length - 1];
  try {
    window.localStorage.removeItem("halonic.first-run.state");
    done("reset");
  } catch (error) {
    done(String(error));
  }`;

/**
 * The first run in a phone-wide window (HAL-22374, gaps G1 and G2 of HAL-22363): from Welcome,
 * with the first run's state cleared so the demo starts it again, Open demo opens Support reply's
 * page, not Home (`shell.phone-opens-on-page`), and its guide card's Run your first workflow
 * shows the first-run bar with Something wrong? and Set up later; Something wrong? opens Check
 * this computer (`first-run.bar`). It ends with Set up later, so no first-run bar stays over the
 * steps after it.
 */
export const firstRunNarrow: Step = {
  id: "first-run-narrow",
  title:
    "In a phone-wide window, Open demo opens Support reply, and the first-run bar has its ways out",
  requirements: ["shell.phone-opens-on-page", "first-run.bar"],
  run: async (context) => {
    const welcome = await inWideWindow(context, () => onWelcome(context));
    if (!welcome.passed) return welcome;
    const reset = await resetFirstRun(context);
    if (!reset.passed) return reset;
    return inSizedWindow(context, phoneSizing, () => checkFirstRun(context));
  },
};

/** Clears the first run's state on this device, so the demo starts the first run again. */
export async function resetFirstRun(context: StepContext): Promise<StepOutcome> {
  const reset = await context.driver.runAsync(resetFirstRunScript, []).catch(String);
  if (reset === "reset") return { passed: true };
  return { passed: false, code: "FIRST_RUN_NOT_RESET", note: `The page said: ${reset}.` };
}

async function checkFirstRun(context: StepContext): Promise<StepOutcome> {
  const opened = await openDemo(context);
  if (!opened.passed) return opened;
  const page = await supportReplyShown(context);
  if (!page.passed) return page;
  const { runFirstWorkflow, somethingWrong, setUpLater, checkThisComputer } = screenText;
  if (!(await clickWhenShown(context, runFirstWorkflow.text, showWaitMs))) {
    const note = `No ${runFirstWorkflow.text} on Support reply's page.`;
    return { passed: false, code: "NO_GUIDE_CARD", note };
  }
  const ways = [somethingWrong.text, setUpLater.text];
  const bar = await waitForText(context, showWaitMs, (text) =>
    ways.every((way) => text.includes(way)) ? true : undefined,
  );
  if (bar.value === undefined) {
    const note = `The first-run bar has no ${missingParts(ways, bar.text)}. Screen: ${lastWords(bar.text)}`;
    return { passed: false, code: "NO_WAY_OUT", note };
  }
  if (!(await clickWhenShown(context, somethingWrong.text, 10_000))) {
    return { passed: false, code: "NO_WAY_OUT", note: `${somethingWrong.text} can't be clicked.` };
  }
  const dialog = await waitForText(context, 10_000, (text) =>
    text.includes(checkThisComputer.text) ? true : undefined,
  );
  const open = await context.driver.count(openDialog).catch(() => 0);
  if (dialog.value === undefined || open === 0) {
    const note = `${somethingWrong.text} opened no ${checkThisComputer.text}. Screen: ${lastWords(dialog.text)}`;
    return { passed: false, code: "NO_CHECK_COMPUTER", note };
  }
  await closeDialogs(context);
  return setUpLaterTakesBarAway(context);
}

/** Clicks the bar's Set up later and passes once the bar, with its Set up later, is gone. */
async function setUpLaterTakesBarAway(context: StepContext): Promise<StepOutcome> {
  const { setUpLater } = screenText;
  if (!(await clickWhenShown(context, setUpLater.text, 10_000))) {
    return { passed: false, code: "NO_WAY_OUT", note: `${setUpLater.text} can't be clicked.` };
  }
  const gone = await waitForText(context, 10_000, (text) =>
    text.includes(setUpLater.text) ? undefined : true,
  );
  if (gone.value === undefined) {
    const note = `${setUpLater.text} left the first-run bar showing. Screen: ${lastWords(gone.text)}`;
    return { passed: false, code: "BAR_STAYED", note };
  }
  return { passed: true };
}

/** Whether the window's title names Support reply's page, read until it does or the wait ends. */
export async function supportReplyShown(context: StepContext): Promise<StepOutcome> {
  const wanted = `${screenText.supportReply.text}${basicsText.titleSeparator.text}`;
  let title = "";
  for (let waited = 0; waited <= showWaitMs; waited += 2_000) {
    title = await context.driver.title().catch(() => "");
    if (title.startsWith(wanted)) return { passed: true };
    await context.sleep(2_000);
  }
  const note = `Open demo showed "${title}", not ${screenText.supportReply.text}'s page.`;
  return { passed: false, code: "DEMO_NOT_ON_SUPPORT_REPLY", note };
}
