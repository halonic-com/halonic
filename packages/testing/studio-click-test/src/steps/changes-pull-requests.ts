import type { TextInFile } from "../place-words.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, xpathString } from "../screen.ts";
import { changesWords } from "./changes-plain-lists.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** The place's name the step reads. `changes-pull-requests.test.ts` checks it is still in its file. */
export const pullRequestsWord = {
  text: "Pull requests",
  file: "packages/studio/shell/src/points/frame.ts",
} as const satisfies TextInFile;

const named = `contains(normalize-space(), ${xpathString(pullRequestsWord.text)})`;

/** Where the step looks: Changes' list column, its Pull requests row, and the sidebar outside it. */
export const pullRequestsParts = {
  sectionRow: `//*[@data-place-list='changes']//*[@data-place-sections]//a[${named}]`,
  currentRow: `//*[@data-place-list='changes']//*[@data-place-sections]//a[@aria-current='page' and ${named}]`,
  sidebarRow: `//nav[@aria-label='Places'][not(ancestor::*[@data-place-list])]//a[${named}]`,
} as const;

/** How long Changes' list column may take to load after Changes opens. */
const listWaitMs = 30_000;
/** How long the Pull requests page may take to open after the click. */
const openWaitMs = 10_000;

/**
 * The step for `shell.list-column-sections` (HAL-21417): in a wide window it opens Changes, finds
 * Pull requests as a row below Changes' list, clicks it, and checks that the list column still
 * shows Changes' list with that row marked, and that no sidebar list beside it lists Pull requests.
 */
export const changesPullRequests: Step = {
  id: "changes-pull-requests",
  title: "Pull requests is a section of Changes' list",
  requirements: ["shell.list-column-sections", "source-control.rail-entry"],
  run: (context) => inWideWindow(context, () => opensPullRequests(context)),
};

async function opensPullRequests(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, changesWords.place.text))) {
    return { passed: false, code: "NO_CHANGES", note: "Changes didn't open from the rail." };
  }
  if (!(await foundWithin(context, pullRequestsParts.sectionRow, listWaitMs))) {
    const note = `Changes' list column shows no "${pullRequestsWord.text}" row.`;
    return { passed: false, code: "NO_PULL_REQUESTS_SECTION", note };
  }
  if (!(await clickXPathWhenShown(context, pullRequestsParts.sectionRow, openWaitMs))) {
    const note = `The "${pullRequestsWord.text}" row in Changes' list couldn't be clicked.`;
    return { passed: false, code: "PULL_REQUESTS_NOT_OPENED", note };
  }
  if (!(await foundWithin(context, pullRequestsParts.currentRow, openWaitMs))) {
    const note = `After the click, the list column no longer shows Changes' list with "${pullRequestsWord.text}" marked.`;
    return { passed: false, code: "CHANGES_LIST_LEFT", note };
  }
  if ((await context.driver.count(pullRequestsParts.sidebarRow)) > 0) {
    const note = `The sidebar beside Changes' list still lists "${pullRequestsWord.text}".`;
    return { passed: false, code: "PULL_REQUESTS_IN_SIDEBAR", note };
  }
  return { passed: true };
}
