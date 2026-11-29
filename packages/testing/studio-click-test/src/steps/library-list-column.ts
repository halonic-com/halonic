import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, placeNamed } from "../screen.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** The active tab's page; the window keeps earlier tabs' pages mounted but hidden. */
const activePage = "//div[@data-tab-page and not(@hidden)]";

/** The parts of the Library in a wide window the step reads. */
export const libraryColumnParts = {
  /** The Library's list pane in the window's list column, outside every tab's page. */
  list: "//*[@data-place-list='library']//*[@data-pane='list']",
  /** The Library's content pane, which is all its page draws beside that list. */
  page: `${activePage}//*[@data-pane='content']`,
  /** A list pane in the active tab's page, which would be a second list column. */
  inPage: `${activePage}//*[@data-pane='list']`,
} as const;

/** How long the rail may take to show Library, and its page, a lazy view, to draw a pane. */
const showWaitMs = 30_000;

/** The list column's widest. */
const listMaxPx = 380;

/** How far the drawn width may be off the widest: the browser rounds to whole pixels. */
const tolerancePx = 1;

/**
 * The step for `library.list-column` (HAL-21062, HAL-21710): in a wide window, where the window
 * draws the Library's list in its list column, it opens the Library from the rail and reads that
 * there is one list column. Studio's 800 × 600 window shows no window's list column, so it runs in
 * {@link inWideWindow}.
 */
export const libraryListColumn: Step = {
  id: "library-list-column",
  title: "In a wide window, the Library's list is in the window's list column, at most 380px",
  requirements: ["library.list-column"],
  run: (context) => inWideWindow(context, () => opensLibraryColumn(context)),
};

/**
 * Opens the Library's page from the rail. A click on the selected entry leaves the tab as it is,
 * and Library's entry holds Agents, Workflows and Routines as well as its own page, so the step
 * opens the Inbox first: Library's click then opens the Library's page whichever page the steps
 * before leave in the tab (as Code's step does, HAL-21448). A window without the Inbox goes on as
 * it is.
 */
async function opensLibraryColumn(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  await openPlace(context, screenText.inbox.text);
  if (!(await clickXPathWhenShown(context, placeNamed(screenText.library.text), showWaitMs))) {
    // The rail shows Library only for a folder with items (`library.rail-entry`).
    return { passed: false, code: "NO_LIBRARY_IN_RAIL", note: "Library isn't on the rail." };
  }
  return oneLibraryListColumn(context);
}

/**
 * Passes when the Library's list pane is in the window's list column, wider than 0 and at most
 * 380px to a pixel, and the active tab's page draws the content pane and no list pane. A list pane
 * that doesn't show in the window's list column within 30 seconds fails as `NO_LIST_PANE`; a page
 * without a content pane within 30 seconds as `NO_LIBRARY_PAGE`; a list pane in the page too as
 * `TWO_LIST_COLUMNS`; another width as `LIST_COLUMN_WIDTH`, naming it.
 */
export async function oneLibraryListColumn(context: StepContext): Promise<StepOutcome> {
  const { list, page, inPage } = libraryColumnParts;
  // Reading a missing element throws, so the step waits for the pane first.
  if (!(await foundWithin(context, list, showWaitMs))) {
    const note = "The window's list column shows no Library list.";
    return { passed: false, code: "NO_LIST_PANE", note };
  }
  // The page is a lazy view: a page not drawn yet has no list pane either, so the step waits for it.
  if (!(await foundWithin(context, page, showWaitMs))) {
    const note = "The rail's Library opened no Library page beside the window's list column.";
    return { passed: false, code: "NO_LIBRARY_PAGE", note };
  }
  if ((await context.driver.count(inPage)) > 0) {
    const note = "The Library's page draws a list pane beside the window's list column.";
    return { passed: false, code: "TWO_LIST_COLUMNS", note };
  }
  const { width } = await context.driver.rect(list);
  if (width > 0 && width <= listMaxPx + tolerancePx) return { passed: true };
  const note = `The list column is ${width}px wide, not more than 0 and at most ${listMaxPx}px.`;
  return { passed: false, code: "LIST_COLUMN_WIDTH", note };
}
