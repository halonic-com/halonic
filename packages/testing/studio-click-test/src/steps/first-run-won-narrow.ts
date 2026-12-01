import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown } from "../screen.ts";
import { phoneSizing, resetFirstRun } from "./first-run-narrow.ts";
import {
  approveRunCard,
  closeAndRunAgain,
  firstRunWonParts,
  type RunAgainPlace,
  winFirstRun,
} from "./first-run-won.ts";
import { onWelcome } from "./focus-ring.ts";
import { answerParts } from "./wait-card.ts";
import { inSizedWindow, inWideWindow } from "./wide-window.ts";

/** How long Approve on Run again's card may take to leave the card. */
const answeredWaitMs = 10_000;

const listPane = "//*[@data-pane='list']";

/**
 * Run again under the Inbox's list, where a one-pane Inbox draws it: a Run again in the hidden
 * item pane, where it was before, doesn't count. A one-pane Inbox keeps its request form in a
 * sheet, so a waiting row in the list says something else waits.
 */
export const underList: RunAgainPlace = {
  runAgain: `${listPane}${firstRunWonParts.runAgain}`,
  othersWaiting: `${listPane}//*[@data-row-id]`,
  othersNote: "Needs you lists a row: something else waits.",
  missingNote: "The list shows neither Run again nor a waiting row.",
};

/**
 * The first run won, then closed, in a phone-wide window (HAL-22577, the narrow half of gap G4 of
 * HAL-22363): `first-run-won`'s walk at 390 × 800, where the Inbox has no item pane, so Close
 * shows the list with focus on Needs you and **Run again** under it
 * (`inbox.answered-view-close-one-pane`), which opens a new run's page that waits. Then, so
 * `first-run-won` after it finds nothing else waiting, it opens that run's card from **Review in
 * Inbox** or **Open Inbox** and approves it, passing once the card's Approve is gone.
 */
export const firstRunWonNarrow: Step = {
  id: "first-run-won-narrow",
  title:
    "In a phone-wide window, Close on the first run's win shows Run again under the Inbox list",
  requirements: ["inbox.answered-view-close-one-pane", "first-run.you-did-it-run-again"],
  needs: ["disconnect"],
  run: async (context) => {
    const welcome = await inWideWindow(context, () => onWelcome(context));
    if (!welcome.passed) return welcome;
    const reset = await resetFirstRun(context);
    if (!reset.passed) return reset;
    return inSizedWindow(context, phoneSizing, async () => {
      const won = await winFirstRun(context);
      if (!won.passed) return won;
      const ranAgain = await closeAndRunAgain(context, underList);
      if (!ranAgain.passed) return ranAgain;
      return answerRunAgain(context);
    });
  },
};

/** Opens Run again's card from its run's page and approves it, so nothing waits after the step. */
async function answerRunAgain(context: StepContext): Promise<StepOutcome> {
  const opened = await clickXPathWhenShown(context, firstRunWonParts.runWaits, answeredWaitMs);
  if (!opened || !(await approveRunCard(context))) {
    const note = "Run again's card can't be approved, so its run still waits.";
    return { passed: false, code: "RUN_AGAIN_WAITS", note };
  }
  for (let waited = 0; waited <= answeredWaitMs; waited += 1_000) {
    // A driver error proves nothing, so it counts as an Approve still there.
    const left = await context.driver.count(answerParts.first).catch(() => 1);
    if (left === 0) return { passed: true };
    await context.sleep(1_000);
  }
  const note = "Run again's card kept its Approve, so its run still waits.";
  return { passed: false, code: "RUN_AGAIN_WAITS", note };
}
