import type { Step, StepContext, StepOutcome } from "../runner.ts";
import {
  buttonNamed,
  clickRow,
  clickWhenShown,
  clickXPathWhenShown,
  foundWithin,
  lastWords,
  waitForText,
  xpathString,
} from "../screen.ts";
import { screenText } from "../words.ts";
import { resetFirstRun, supportReplyShown } from "./first-run-narrow.ts";
import { onWelcome } from "./focus-ring.ts";
import { openDemo } from "./open-demo.ts";
import { answerParts } from "./wait-card.ts";
import { inWideWindow } from "./wide-window.ts";

const firstRunWords = "packages/studio/features/first-run/src/first-run-words.ts";

/** The words this step reads. `first-run-won.test.ts` checks each is still in its file. */
export const firstRunWonText = {
  sample: {
    text: "Just show me, with Sample answers",
    file: "packages/studio/features/first-run/src/pick-model/pick-model-words.ts",
  },
  continue: {
    text: "Continue",
    file: "packages/studio/features/first-run/src/pick-model/pick-model-words.ts",
  },
  openInbox: {
    text: "Open Inbox",
    file: "packages/studio/features/runs/src/run-view/guided-run.ts",
  },
  youDidIt: { text: "Your first run is done.", file: firstRunWords },
  close: { text: "Close", file: firstRunWords },
  needsYou: { text: "Needs you", file: "packages/studio/features/inbox/src/ui/inbox-page.tsx" },
  empty: { text: "Approvals and questions from your runs show up here.", file: firstRunWords },
  runAgain: { text: "Run again", file: firstRunWords },
  runPage: { text: "Run ", file: "packages/studio/features/runs/src/run-words.ts" },
  reviewInInbox: {
    text: "Review in Inbox",
    file: "packages/studio/features/runs/src/run-words.ts",
  },
} as const;

/** How long the first run, on Sample answers, may take to reach its wait step. */
const runWaitMs = 3 * 60_000;
const showWaitMs = 30_000;
/** Longer than the Inbox card's 1 s guard against a press that comes too soon. */
const decisionGuardMs = 1_500;

const { empty: emptyLine, youDidIt: youDidItTitle } = firstRunWonText;
// Pick a model's options are native radios inside a <label> with the title (`OptionCard`), so the
// option is clicked by its radio: no button or link holds the title.
const sampleTitle = `//*[normalize-space()=${xpathString(firstRunWonText.sample.text)}]`;
const sampleRadio = `//label[.${sampleTitle}]//input[@type='radio']`;
const emptyPane = `//section[.//p[normalize-space()=${xpathString(emptyLine.text)}]]`;
const youDidItHeading = `.//h2[contains(normalize-space(), ${xpathString(youDidItTitle.text)})]`;
const youDidIt = `//section[${youDidItHeading}]`;

/**
 * Pick a model's Sample answers radio, found by its title; "You did it", found by its title so its
 * Close is the one in it; the pane's **Run again**, found by the empty line beside it; and the
 * Inbox's request form, which the pane shows while items wait; and the run page's button to the
 * Inbox, which shows once Run again's run waits: **Review in Inbox**, or a guided run's **Open
 * Inbox**.
 */
export const firstRunWonParts = {
  sample: sampleRadio,
  youDidIt,
  close: `${youDidIt}${buttonNamed(firstRunWonText.close.text)}`,
  runAgain: `${emptyPane}${buttonNamed(firstRunWonText.runAgain.text)}`,
  requestForm: "//form[@data-request-form]",
  runWaits: `${buttonNamed(firstRunWonText.reviewInInbox.text)} | ${buttonNamed(firstRunWonText.openInbox.text)}`,
} as const;
const { close: closeButton, runAgain: runAgainButton, requestForm, runWaits } = firstRunWonParts;

/**
 * Where Close's **Run again** shows, and what shows there instead while something else waits in
 * Needs you, with the notes for either miss.
 */
export interface RunAgainPlace {
  /** Run again's XPath. */
  readonly runAgain: string;
  /** What shows, in Run again's place or beside it, while something else waits. */
  readonly othersWaiting: string;
  /** The note for `OTHERS_WAITING`. */
  readonly othersNote: string;
  /** The note for `NO_RUN_AGAIN`. */
  readonly missingNote: string;
}

/** The empty item pane of a wide window, which shows the request form while items wait. */
const inItemPane: RunAgainPlace = {
  runAgain: runAgainButton,
  othersWaiting: requestForm,
  othersNote: "The pane shows the request form: something else waits in Needs you.",
  missingNote: "The pane shows neither Run again nor the form.",
};

/**
 * The first run won, then closed (HAL-22406, gap G4 of HAL-22363): from Welcome, with the first
 * run's state cleared, Open demo and the guide card start the first run on Sample answers, and its
 * **Open Inbox** opens its card. Approve shows "Your first run is done."; its Close puts focus on
 * the Needs you heading (`inbox.answered-view-close`), and the pane shows the Inbox's empty line
 * with **Run again**, which opens a new run's page (`first-run.you-did-it-run-again`); the step
 * passes once that run waits, so the wait card step's count of cards already has its card. With
 * anything waiting the pane shows the usual request form, and the step fails as `OTHERS_WAITING`:
 * so it runs after Disconnect takes the Paperclip cards out of the Inbox, which it needs for the
 * runs that pick the card steps but not Disconnect, and before the wait card step leaves its run
 * waiting. It leaves Run again's run waiting; the wait card step waits for one more card.
 */
export const firstRunWon: Step = {
  id: "first-run-won",
  title: "After the first run's win, Close puts focus on Needs you, and Run again starts it again",
  requirements: ["inbox.answered-view-close", "first-run.you-did-it-run-again"],
  needs: ["disconnect"],
  run: (context) =>
    inWideWindow(context, async () => {
      const welcome = await onWelcome(context);
      if (!welcome.passed) return welcome;
      const reset = await resetFirstRun(context);
      if (!reset.passed) return reset;
      const won = await winFirstRun(context);
      if (!won.passed) return won;
      return closeAndRunAgain(context);
    }),
};

/** Opens the demo, starts the first run on Sample answers and approves its card in the Inbox. */
export async function winFirstRun(context: StepContext): Promise<StepOutcome> {
  const opened = await openDemo(context);
  if (!opened.passed) return opened;
  const page = await supportReplyShown(context);
  if (!page.passed) return page;
  const { continue: continueWord, openInbox, youDidIt: title } = firstRunWonText;
  const started =
    (await clickWhenShown(context, screenText.runFirstWorkflow.text, showWaitMs)) &&
    (await clickXPathWhenShown(context, sampleRadio, showWaitMs)) &&
    (await clickXPathWhenShown(context, buttonNamed(continueWord.text), showWaitMs));
  if (!started) return failure(context, "FIRST_RUN_NOT_STARTED");
  if (!(await clickXPathWhenShown(context, buttonNamed(openInbox.text), runWaitMs))) {
    return failure(context, "NO_OPEN_INBOX");
  }
  if (!(await approveRunCard(context))) return failure(context, "NO_WAIT_ANSWERS");
  if (!(await foundWithin(context, youDidIt, showWaitMs))) {
    return failure(context, "NO_YOU_DID_IT", `No "${title.text}" after Approve.`);
  }
  return { passed: true };
}

/**
 * Clicks Approve on the run's card. Open Inbox may leave the card closed in the Inbox's list, as
 * the click test's run 46584004720 saw, so the card is then opened from its row, as `wait-card`
 * does. The click waits out the card's 1 s guard (`inbox.approval-card`), which silently drops a
 * pointer press in the card's first second, as the click test's run 46591408799 saw.
 */
export async function approveRunCard(context: StepContext): Promise<boolean> {
  if (!(await foundWithin(context, answerParts.first, 10_000))) {
    await clickRow(context, screenText.waitTitle.text, 10_000);
    if (!(await foundWithin(context, answerParts.first, 20_000))) return false;
  }
  await context.sleep(decisionGuardMs);
  return clickXPathWhenShown(context, answerParts.first, 10_000);
}

/**
 * Closes "You did it", reads where focus went, then tries Run again where `place` says: the empty
 * pane by default.
 */
export async function closeAndRunAgain(
  context: StepContext,
  place: RunAgainPlace = inItemPane,
): Promise<StepOutcome> {
  const { needsYou, runPage } = firstRunWonText;
  if (!(await clickXPathWhenShown(context, closeButton, 10_000))) {
    return failure(context, "NO_CLOSE");
  }
  const focused = await context.driver.focused();
  // The kit draws list headings in capitals, and the focused text is the text as drawn (the click
  // test's run 46596920714 read "NEEDS YOU"), so case doesn't count.
  if (focused === undefined || !startsWithAnyCase(focused.text, needsYou.text)) {
    const on = focused === undefined ? "the page body" : `${focused.tag} "${focused.text}"`;
    const note = `Close left focus on ${on}, not the ${needsYou.text} heading.`;
    return { passed: false, code: "FOCUS_LOST", note };
  }
  if (!(await foundWithin(context, place.runAgain, 10_000))) {
    // Something else waits in Needs you: the step ran too late to check Run again.
    if ((await context.driver.count(place.othersWaiting).catch(() => 0)) > 0) {
      return failure(context, "OTHERS_WAITING", place.othersNote);
    }
    return failure(context, "NO_RUN_AGAIN", place.missingNote);
  }
  await context.driver.click(place.runAgain);
  const shown = await waitForTitle(context, runPage.text);
  if (!shown) return failure(context, "NO_RUN_PAGE", "Run again opened no run's page.");
  if (!(await foundWithin(context, runWaits, runWaitMs))) {
    return failure(context, "NO_RUN_WAIT", "Run again's run didn't reach its wait step.");
  }
  return { passed: true };
}

/** Whether `text` starts with `start`, whatever the case of either. */
function startsWithAnyCase(text: string, start: string): boolean {
  return text.toLowerCase().startsWith(start.toLowerCase());
}

/** Whether the window's title starts with `start` within the wait. */
async function waitForTitle(context: StepContext, start: string): Promise<boolean> {
  for (let waited = 0; waited <= showWaitMs; waited += 2_000) {
    const title = await context.driver.title().catch(() => "");
    if (title.startsWith(start)) return true;
    await context.sleep(2_000);
  }
  return false;
}

/** A failure with what the screen says last, after `note` when there is one. */
async function failure(context: StepContext, code: string, note?: string): Promise<StepOutcome> {
  const { text } = await waitForText(context, 0, () => undefined);
  const screen = `Screen: ${lastWords(text)}`;
  return { passed: false, code, note: note === undefined ? screen : `${note} ${screen}` };
}
