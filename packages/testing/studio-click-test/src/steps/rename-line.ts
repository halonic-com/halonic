import type { Step, StepContext, StepOutcome } from "../runner.ts";
import {
  clickXPathWhenShown,
  foundWithin,
  lastWords,
  pollEveryMs,
  waitForText,
  xpathString,
} from "../screen.ts";
import { keys } from "../webdriver.ts";
import { renameLineText } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { onWriterPage } from "./try-it.ts";

const { agentKind, alsoUpdates, supportReply, readStep, draftStep } = renameLineText;

/**
 * Writer's name field in its page header, which the shell names "<kind> name"
 * (`item-header.tsx`).
 */
export const writerNameField = `//input[@aria-label='${agentKind.text} name']`;

/** What the step types after Writer's name: a new name nothing else uses. */
export const typedAfterName = " draft";

/**
 * The line under Writer's name field while a new name is typed: the demo's Support reply runs
 * Writer in two steps, named as their cards on its canvas are.
 */
export const writerRenameLine = `${alsoUpdates.text} 2 places: ${supportReply.text} (${readStep.text}), ${supportReply.text} (${draftStep.text})`;

/**
 * The line as the field's description: the element the field's `aria-describedby` names, holding
 * the line's words. The page text won't do, since the frame's live region keeps the words the
 * field read out until the next announcement.
 */
export const lineUnderField = `//*[@id=${writerNameField}/@aria-describedby][normalize-space()=${xpathString(writerRenameLine)}]`;

/** Writer's name field while it has a line: `NameField` describes it only then. */
export const fieldWithLine = `${writerNameField}[@aria-describedby]`;

/**
 * The rename line step (HAL-20298): on Writer's page, typing a new name shows under the field what
 * else the rename updates, and Esc puts the old name back, so nothing is renamed.
 */
export const renameLine: Step = {
  id: "rename-line",
  title: "Renaming Writer says it also updates its two Support reply steps",
  requirements: ["shell.item-page-name-note", "agents.page.rename-places"],
  run: async (context) => {
    const workspace = await onWorkspaceWithoutSettings(context);
    if (!workspace.passed) return workspace;
    if (!(await onWriterPage(context))) return await failure(context, "NO_WRITER");
    if (!(await clickXPathWhenShown(context, writerNameField, 10_000))) {
      return await failure(context, "NO_NAME_FIELD");
    }
    // The click puts the caret where it lands, so End first: the name becomes "Writer draft".
    await context.driver.pressKeys([keys.end]);
    await context.driver.type(writerNameField, typedAfterName);
    const shown = await foundWithin(context, lineUnderField, 10_000);
    await context.driver.pressKeys([keys.escape]);
    if (!shown) return await failure(context, "NO_LINE");
    if (await goneWithin(context, fieldWithLine, 4_000)) return { passed: true };
    return await failure(context, "LINE_STAYS");
  },
};

/** Whether `xpath` finds nothing within `waitMs`. */
async function goneWithin(context: StepContext, xpath: string, waitMs: number): Promise<boolean> {
  for (let waited = 0; waited <= waitMs; waited += pollEveryMs) {
    if ((await context.driver.count(xpath)) === 0) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}

async function failure(context: StepContext, code: string): Promise<StepOutcome> {
  const { text } = await waitForText(context, 0, () => undefined);
  return { passed: false, code, note: `Screen: ${lastWords(text)}` };
}
