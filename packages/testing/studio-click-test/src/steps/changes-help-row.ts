import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathOrWhyNot, foundWithin, pollEveryMs, xpathString } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { buttonLabels } from "../words.ts";
import { changesWords } from "./changes-plain-lists.ts";
import { pullRequestsParts, pullRequestsWord } from "./changes-pull-requests.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

const column = "//*[@data-place-list='changes']";
/** The Help menu's trigger among the rows below the list, a kit Menu's (`places-list.tsx`). */
const help = `${column}//*[@data-place-sections]//nav/button[@aria-haspopup='menu' and normalize-space()=${xpathString(buttonLabels.help.text)}]`;

/** Where the step looks: Changes' list column and the Help row below its list. */
export const changesHelpParts = {
  column,
  help,
  /** The Help row with the Pull requests row before it, among the rows below the list. */
  belowSections: `${help}[preceding-sibling::*//a[contains(., ${xpathString(pullRequestsWord.text)})]]`,
  /** The Help row while its menu is open. */
  open: `${help}[@aria-expanded='true']`,
} as const;

/** How long Changes' list column may take to show after Changes opens. */
const listWaitMs = 30_000;
/** How long the Help row or its menu may take to show, or the menu to close. */
const shownWaitMs = 10_000;

/**
 * The step for the Help row beside a list (HAL-21703): in a wide window it opens Changes, whose
 * list the window's list column shows in place of the places, and finds Help below that list,
 * after the Pull requests row where the list has one (`shell.help-menu`). It opens the Help menu
 * from that row and closes it with Escape, so the steps after it find no menu open.
 */
export const changesHelpRow: Step = {
  id: "changes-help-row",
  title: "Help shows below Changes' list in the list column",
  requirements: ["shell.help-menu", "shell.rail-frame"],
  run: (context) => inWideWindow(context, () => findsHelp(context)),
};

async function findsHelp(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, changesWords.place.text))) {
    return { passed: false, code: "NO_CHANGES", note: "Changes didn't open from the rail." };
  }
  if (!(await foundWithin(context, changesHelpParts.column, listWaitMs))) {
    const note = "The window's list column doesn't show Changes' list.";
    return { passed: false, code: "NO_CHANGES_LIST", note };
  }
  if (!(await foundWithin(context, changesHelpParts.help, shownWaitMs))) {
    const note = `Changes' list column shows no "${buttonLabels.help.text}" row below its list.`;
    return { passed: false, code: "NO_HELP_ROW", note };
  }
  const listsPullRequests = (await context.driver.count(pullRequestsParts.sectionRow)) > 0;
  if (listsPullRequests && (await context.driver.count(changesHelpParts.belowSections)) === 0) {
    const note = `"${buttonLabels.help.text}" isn't below the "${pullRequestsWord.text}" row in Changes' list column.`;
    return { passed: false, code: "HELP_ABOVE_SECTIONS", note };
  }
  return opensMenu(context);
}

/** Opens the Help menu from the row, then closes it with Escape. */
async function opensMenu(context: StepContext): Promise<StepOutcome> {
  const notClicked = await clickXPathOrWhyNot(context, changesHelpParts.help, shownWaitMs);
  if (notClicked !== undefined) {
    const note = `The "${buttonLabels.help.text}" row below Changes' list couldn't be clicked: ${notClicked}.`;
    return { passed: false, code: "HELP_NOT_CLICKED", note };
  }
  if (!(await foundWithin(context, changesHelpParts.open, shownWaitMs))) {
    const note = `The "${buttonLabels.help.text}" row below Changes' list opened no menu.`;
    return { passed: false, code: "NO_HELP_MENU", note };
  }
  await context.driver.pressKeys([keys.escape]);
  for (let waited = 0; waited <= shownWaitMs; waited += pollEveryMs) {
    if ((await context.driver.count(changesHelpParts.open)) === 0) return { passed: true };
    await context.sleep(pollEveryMs);
  }
  const note = "Escape left the Help menu open.";
  return { passed: false, code: "HELP_MENU_STAYED_OPEN", note };
}
