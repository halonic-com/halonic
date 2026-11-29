import { runsPlaceText } from "../place-words.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import {
  buttonNamed,
  clickXPathWhenShown,
  foundWithin,
  pollEveryMs,
  xpathString,
} from "../screen.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** Where the Runs app's filter words live; `runs-filters.test.ts` checks each is still there. */
const filtersFile = "packages/studio/features/runs/src/app/app-filters.ts";

/** The words the step reads and presses, from the Runs app's filters (`runs.app-filters`). */
export const runsFilterText = {
  textFilter: { text: "Search runs", file: filtersFile },
  noMatch: { text: "No runs match these filters.", file: filtersFile },
  clear: { text: "Clear filters", file: filtersFile },
} as const;

/** What the step types: no run's name, line, task or id holds it. */
export const unmatchedText = "zz-no-such-run";

/**
 * The Runs list in the window's list column, where a wide window draws it (`runs.list-column`):
 * the window has one, for the active tab.
 */
const listColumn = "//*[@data-place-list]//*[@data-part='runs-list']";

/** The Runs app's filter parts in the window's list column. */
export const runsFilterParts = {
  textFilter: `${listColumn}//input[@aria-label='${runsFilterText.textFilter.text}']`,
  rows: `${listColumn}//*[@data-row-id]`,
  clear: `${listColumn}${buttonNamed(runsFilterText.clear.text)}`,
  /** The no-match line in the column only: the table and the announcer say it too. */
  noMatch: `${listColumn}//p[normalize-space()=${xpathString(runsFilterText.noMatch.text)}]`,
} as const;

/** How long the Runs app, a lazy view, may take to draw its list and its filters. */
const listWaitMs = 30_000;

/** How long the list may take to follow a filter. */
const filterWaitMs = 10_000;

/**
 * The step for `runs.app-filters` (HAL-21418): in a wide window it opens Runs, waits for the text
 * filter over the list column and its rows, types text no run holds, and reads "No runs match
 * these filters."; then it presses **Clear filters** there, which must bring every row back. The
 * wait card's run, left by the step it needs, gives the list a run to filter.
 */
export const runsFilters: Step = {
  id: "runs-filters",
  title:
    "The Runs list's text filter leaves no run for unknown text, and Clear filters shows them all",
  requirements: ["runs.app-filters"],
  // The wait card's run is the run to filter, so a build that picks this step runs that one too.
  needs: ["wait-card"],
  run: (context) => inWideWindow(context, () => filtersRuns(context)),
};

async function filtersRuns(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, runsPlaceText.text))) {
    return { passed: false, code: "NO_RUNS_PLACE", note: "Runs didn't open from Places." };
  }
  return filterAndClear(context);
}

/**
 * Types text no run holds in the text filter and presses **Clear filters**. Fails as
 * `NO_RUNS_FILTERS` when the text filter doesn't show within 30 seconds, `NO_RUNS` when the list
 * has no row to filter, `FILTER_KEEPS_RUNS` when the text leaves rows or no "No runs match these
 * filters.", and `CLEAR_FILTERS_LEAVES_RUNS_OUT` when **Clear filters** doesn't bring every row
 * back.
 */
export async function filterAndClear(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  if (!(await foundWithin(context, runsFilterParts.textFilter, listWaitMs))) {
    const note = `Runs shows no "${runsFilterText.textFilter.text}" over its list.`;
    return { passed: false, code: "NO_RUNS_FILTERS", note };
  }
  const rows = await driver.count(runsFilterParts.rows);
  if (rows === 0) {
    return { passed: false, code: "NO_RUNS", note: "Runs lists no run to filter." };
  }
  await driver.type(runsFilterParts.textFilter, unmatchedText);
  const said = await foundWithin(context, runsFilterParts.noMatch, filterWaitMs);
  const left = await driver.count(runsFilterParts.rows);
  if (!said || left > 0) {
    const unsaid = said ? "" : `, and the list doesn't say "${runsFilterText.noMatch.text}"`;
    const note = `"${unmatchedText}" leaves ${left} of ${rows} rows${unsaid}.`;
    return { passed: false, code: "FILTER_KEEPS_RUNS", note };
  }
  if (!(await clickXPathWhenShown(context, runsFilterParts.clear, filterWaitMs))) {
    const note = `The list shows no "${runsFilterText.clear.text}" under its no-match line.`;
    return { passed: false, code: "CLEAR_FILTERS_LEAVES_RUNS_OUT", note };
  }
  if (await rowsBack(context, rows)) return { passed: true };
  const note = `After "${runsFilterText.clear.text}" the list shows ${await driver.count(runsFilterParts.rows)} of ${rows} rows.`;
  return { passed: false, code: "CLEAR_FILTERS_LEAVES_RUNS_OUT", note };
}

/** Whether the list shows `rows` rows again within the filter wait. */
async function rowsBack(context: StepContext, rows: number): Promise<boolean> {
  const xpath = runsFilterParts.rows;
  for (let waited = 0; waited <= filterWaitMs; waited += pollEveryMs) {
    if ((await context.driver.count(xpath)) === rows) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}
