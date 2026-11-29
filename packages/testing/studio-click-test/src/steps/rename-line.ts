import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, lastWords, waitForText } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { renameLineText } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { onWriterPage } from "./try-it.ts";

const { agentKind, alsoUpdates, supportReply, readStep, draftStep } = renameLineText;

/** Writer's name field in its page header, which the shell names "<kind> name" (`item-header.tsx`). */
export const writerNameField = `//input[@aria-label='${agentKind.text} name']`;

/** What the step types after Writer's name: a new name nothing else uses. */
export const typedAfterName = " draft";

/**
 * The line under Writer's name field while a new name is typed: the demo's Support reply runs
 * Writer in two steps, named as their cards on its canvas are.
 */
export const writerRenameLine = `${alsoUpdates.text} 2 places: ${supportReply.text} (${readStep.text}), ${supportReply.text} (${draftStep.text})`;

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
    // Typing into a field puts the text after what it holds, so the name becomes "Writer draft".
    await context.driver.type(writerNameField, typedAfterName);
    const shown = await waitForText(context, 10_000, (text) =>
      text.includes(writerRenameLine) ? true : undefined,
    );
    await context.driver.pressKeys([keys.escape]);
    if (shown.value !== true) {
      return { passed: false, code: "NO_LINE", note: `Screen: ${lastWords(shown.text)}` };
    }
    const gone = await waitForText(context, 4_000, (text) =>
      text.includes(alsoUpdates.text) ? undefined : true,
    );
    if (gone.value === true) return { passed: true };
    return { passed: false, code: "LINE_STAYS", note: `Screen: ${lastWords(gone.text)}` };
  },
};

async function failure(context: StepContext, code: string): Promise<StepOutcome> {
  const { text } = await waitForText(context, 0, () => undefined);
  return { passed: false, code, note: `Screen: ${lastWords(text)}` };
}
