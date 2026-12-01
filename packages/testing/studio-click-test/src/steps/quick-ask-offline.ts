import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { lastWords, pollEveryMs, xpathString } from "../screen.ts";
import { seedNames } from "../test-paperclip.ts";
import { keys } from "../webdriver.ts";
import { quickAskText } from "../words.ts";
import { openAppWindow } from "./app-window.ts";
import { quickAskParts, quickAskTextarea, waitForChip } from "./quick-ask-look.ts";

/** What the step asks, invented, so it is plain in the seeded agent's chat which step sent it. */
export const offlineQuestion = "Acme click test: are you still there?";

/** An amber dot, as quick ask draws it next to its offline words (`bg-attention-fill`). */
const amberDot =
  "span[@aria-hidden='true'][contains(concat(' ', @class, ' '), ' bg-attention-fill ')]";

const offlineWord = xpathString(quickAskText.offline.text);

/** Quick ask's offline parts as the step finds them, by their data keys and roles. */
export const offlineParts = {
  lostLine: `${quickAskParts.box}//p[@data-lost-connection]`,
  lostDot: `${quickAskParts.box}//p[@data-lost-connection]/${amberDot}`,
  hintDot: `${quickAskParts.box}//p[@data-source-offline]/${amberDot}`,
  picker: `${quickAskParts.box}//*[@role='listbox']`,
  // A group's label, which the picker draws muted, as the Offline word should be.
  groupLabel: `${quickAskParts.box}//*[@role='listbox']/*[@role='group']/p`,
  // The seeded agent's row, whose doing word reads Offline.
  offlineWord: `${quickAskParts.box}//*[@role='option'][contains(., ${xpathString(seedNames.agent)})]//span[normalize-space()=${offlineWord}]`,
  offlineDot: `${quickAskParts.box}//*[@role='option'][contains(., ${xpathString(seedNames.agent)})]//span[normalize-space()=${offlineWord}]/${amberDot}`,
} as const;

/** How long the box may take to show the question waiting for its answer. */
const askedWaitMs = 30_000;

/** How long the box may take to see the source go or come back: the host reads it every minute. */
const sourceWaitMs = 150_000;

/**
 * How long the hint row may take to say the source is offline once the lost line shows: the box
 * reads the agents for it apart from the answer's read, so it can land a read or two later.
 */
const hintWaitMs = 30_000;

/** How long the picker may take to show after Tab. */
const pickerWaitMs = 10_000;

// The box's window was shown once already (step `quick-ask-look`) and Esc hid it, so the box draws
// again only when its page hears the focus event or the document showing. The click test's
// `--app ask` can't give that window the focus, and the runner's first run of this step found the
// page blank. This sends the page the focus event it gets when it comes to the front, as
// `rail-front.ts` does: WebDriver can't put a window in front.
export const showBoxScript = `
  const done = arguments[arguments.length - 1];
  window.dispatchEvent(new Event("focus"));
  done("shown");
`;

/**
 * Quick ask while Paperclip can't be reached (`quick-ask.offline`, HAL-21526). The step starts
 * `Halonic --app ask` again, sends its page the focus event so the box draws, asks the picked
 * agent a question, which the seeded agent never answers, and waits for "You can close this".
 * Then the suite drops the test Paperclip's calls, and the step waits for the lost-connection
 * line, alone, then waits for "{source} is offline" in the hint row and reads "Offline" on the
 * seeded agent's picker row, each with an amber dot, the word in the muted colour of the picker's
 * group label rather than amber. Paperclip comes back, and the step waits for "You can close this" in
 * place of the lost line, so the steps after it find the connection online. Esc hides the box.
 */
export const quickAskOffline: Step = {
  id: "quick-ask-offline",
  title: "Quick ask: the lost-connection line, the offline hint and Offline in the picker",
  requirements: ["quick-ask.offline"],
  needs: ["connect-paperclip"],
  run: async (context) => {
    const window = await openAppWindow(
      context,
      "Halonic",
      (_text, label) => label === "ask",
      false,
      ["--app", "ask"],
    );
    if (!window.opened) {
      const note = `Halonic --app ask showed no ask window. Last: ${lastWords(window.text)}`;
      return { passed: false, code: "NO_WINDOW", note };
    }
    const outcome = await askThenLoseConnection(context);
    await context.driver.pressKeys([keys.escape]);
    await context.driver.switchToWindow(context.mainWindow);
    return outcome;
  },
};

/** Asks while Paperclip is reachable, reads the offline states without it, then gives it back. */
async function askThenLoseConnection(context: StepContext): Promise<StepOutcome> {
  await context.driver.runAsync(showBoxScript, []);
  await waitForChip(context);
  if ((await context.driver.count(quickAskTextarea)) === 0) {
    const note = `The ask window shows no box. Last: ${lastWords(await context.driver.pageText())}`;
    return { passed: false, code: "NO_BOX", note };
  }
  await context.driver.type(quickAskTextarea, offlineQuestion);
  await context.driver.pressKeys([keys.enter]);
  if (!(await until(context, askedWaitMs, (text) => text.includes(quickAskText.canClose.text)))) {
    const note = "The box never showed the question waiting for its answer.";
    return { passed: false, code: "NOT_ASKED", note };
  }
  context.setPaperclipReachable(false);
  const offline = await whileOffline(context).finally(() => context.setPaperclipReachable(true));
  const back = await onlineAgain(context);
  return offline.passed ? back : offline;
}

/** The lost-connection line alone, then the hint row and the picker, while Paperclip is gone. */
async function whileOffline(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  if (
    !(await until(
      context,
      sourceWaitMs,
      async () => (await driver.count(offlineParts.lostLine)) > 0,
    ))
  ) {
    const note = "The working line never gave way to the lost-connection line.";
    return { passed: false, code: "NO_LOST_LINE", note };
  }
  const text = await driver.pageText();
  const source = lostSource(text);
  if (source === undefined || !source.startsWith("Paperclip")) {
    const note = `The lost-connection line names no Paperclip source. Last: ${lastWords(text)}`;
    return { passed: false, code: "NO_LOST_LINE", note };
  }
  if (text.includes(quickAskText.canClose.text)) {
    const note = "The lost-connection line shows with You can close this under it.";
    return { passed: false, code: "LOST_LINE_NOT_ALONE", note };
  }
  const hint = `${source}${quickAskText.sourceOffline.text}`;
  const hintShows = await until(
    context,
    hintWaitMs,
    async (now) => now.includes(hint) && (await driver.count(offlineParts.hintDot)) > 0,
  );
  if (!hintShows) {
    const last = lastWords(await driver.pageText());
    const note = `The hint row has no "${hint}" with an amber dot. Last: ${last}`;
    return { passed: false, code: "NO_OFFLINE_HINT", note };
  }
  if ((await driver.count(offlineParts.lostDot)) === 0) {
    return {
      passed: false,
      code: "NO_LOST_DOT",
      note: "The lost-connection line has no amber dot.",
    };
  }
  return pickerSaysOffline(context);
}

/**
 * Tab opens the picker: the seeded agent's row says Offline with an amber dot, in the muted colour
 * of the picker's group label (look check HAL-21545). Esc goes back to the text box.
 */
async function pickerSaysOffline(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  await driver.pressKeys([keys.tab]);
  if (
    !(await until(context, pickerWaitMs, async () => (await driver.count(offlineParts.picker)) > 0))
  ) {
    return { passed: false, code: "NO_PICKER", note: "Tab opened no agent picker." };
  }
  const outcome = await offlineRow(context);
  await driver.pressKeys([keys.escape]);
  return outcome;
}

/** Reads the seeded agent's picker row: Offline, its amber dot, and the word muted. */
async function offlineRow(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  if ((await driver.count(offlineParts.offlineWord)) === 0) {
    const note = `The picker's ${seedNames.agent} row doesn't say ${quickAskText.offline.text}.`;
    return { passed: false, code: "NO_PICKER_OFFLINE", note };
  }
  if ((await driver.count(offlineParts.offlineDot)) === 0) {
    const note = `${quickAskText.offline.text} in the picker has no amber dot.`;
    return { passed: false, code: "NO_PICKER_OFFLINE", note };
  }
  // Compared with a muted part, not the dot: in Light, amber text and the amber fill differ.
  const word = await driver.cssValue(offlineParts.offlineWord, "color");
  const muted = await driver.cssValue(offlineParts.groupLabel, "color");
  if (word !== muted) {
    const note = `${quickAskText.offline.text} in the picker is drawn in ${word}, not the group label's ${muted}.`;
    return { passed: false, code: "OFFLINE_WORD_NOT_MUTED", note };
  }
  return { passed: true };
}

/** Waits for the lost line to give way to You can close this again, with Paperclip back. */
async function onlineAgain(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  const back = await until(
    context,
    sourceWaitMs,
    async (text) =>
      text.includes(quickAskText.canClose.text) &&
      (await driver.count(offlineParts.lostLine)) === 0,
  );
  if (back) return { passed: true };
  const note = "The lost-connection line stayed with Paperclip back.";
  return { passed: false, code: "LOST_LINE_STAYED", note };
}

/** The source the lost-connection line names, such as "Paperclip · Acme Click Test". */
export function lostSource(text: string): string | undefined {
  const { lostConnection, answerStillComes } = quickAskText;
  const start = text.indexOf(lostConnection.text);
  if (start === -1) return undefined;
  const from = start + lostConnection.text.length;
  const end = text.indexOf(answerStillComes.text, from);
  return end === -1 ? undefined : text.slice(from, end);
}

/** Reads the page until `found` holds, for at most `waitMs`. */
async function until(
  context: StepContext,
  waitMs: number,
  found: (text: string) => boolean | Promise<boolean>,
): Promise<boolean> {
  for (let waited = 0; waited <= waitMs; waited += pollEveryMs) {
    const text = await context.driver.pageText().catch(() => "");
    if (await found(text)) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}
