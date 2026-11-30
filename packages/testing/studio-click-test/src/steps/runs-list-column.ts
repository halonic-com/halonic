import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { foundWithin } from "../screen.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { canvasLookFailure, runCanvasParts, runCanvasText } from "./run-canvas-look.ts";
import { tableRowsFailure } from "./runs-table-look.ts";
import { inWideWindow } from "./wide-window.ts";

/**
 * The Runs list in the window's list column, where a wide window draws it (`runs.list-column`),
 * its first row's cell, a list column in the active tab's page, which Runs no longer draws there,
 * and the page's content pane once it shows a run rather than the runs table. The window keeps
 * earlier tabs' pages mounted but hidden, so the XPaths leave those out.
 */
export const runsColumnParts = {
  list: "//*[@data-place-list]//*[@data-part='runs-list']",
  firstRow:
    "(//*[@data-place-list]//*[@data-part='runs-list']//*[@data-row-id]//*[@role='gridcell'])[1]",
  inPage:
    "//div[@data-tab-page and not(@hidden)]//*[@data-part='list-column' or @data-part='runs-list']",
  runInPane:
    "//div[@data-tab-page and not(@hidden)]//*[@data-part='run-pane' and not(.//*[@data-part='runs-table'])]",
  closeRun:
    "//div[@data-tab-page and not(@hidden)]//*[@data-part='run-pane']//header//button[@aria-label='Close run']",
  tableInPane:
    "//div[@data-tab-page and not(@hidden)]//*[@data-part='run-pane']//*[@data-part='runs-table']",
} as const;

/** How long Runs, a lazy view, may take to draw its list, and a run's page to replace the table. */
const waitMs = 30_000;

/**
 * The step for `runs.list-column` (HAL-21158): in a wide window it opens Runs and reads that the
 * list is in the window's list column alone, then opens the first run listed there, reads that
 * the page beside it shows that run on its workflow's canvas, drawn as the run canvas's looks say
 * (HAL-21965), and closes it with the run's ✕ (HAL-21875), back to the runs table's flat rows. The
 * click test's Studio has no agent host, so the list is the workspace's own runs. Studio's
 * 800 × 600 window shows one pane at a time, so it runs in {@link inWideWindow}.
 */
export const runsListColumn: Step = {
  id: "runs-list-column",
  title:
    "In a wide window, the Runs list is in the window's list column and opens a run beside it on its canvas, which its ✕ closes",
  requirements: [
    "runs.list-column",
    "runs.run-canvas",
    "runs.run-canvas-looks",
    "workflows.canvas.run-look",
    "runs.runs-table-rows",
  ],
  run: (context) => inWideWindow(context, () => opensRunsColumn(context)),
};

async function opensRunsColumn(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, screenText.runs.text))) {
    return { passed: false, code: "NO_RUNS", note: "Runs didn't open from Places." };
  }
  return runsInListColumn(context);
}

/**
 * Passes when the Runs list is in the window's list column, the active tab's page draws no list
 * column, and the first run listed, if any, shows in the page's content pane once clicked. A list
 * that doesn't show in the window's list column within 30 seconds fails as `NO_RUNS_LIST`; a list
 * column in the page too as `TWO_LIST_COLUMNS`; a run whose page doesn't replace the runs table
 * within 30 seconds as `RUN_NOT_IN_PANE`, and one with no docked Every step card, so not on its
 * workflow's canvas (`runs.run-canvas`), as `RUN_NOT_ON_CANVAS`. The canvas's look is read next
 * (`canvasLookFailure`). The run's ✕ then closes it: a run with no ✕ fails as `NO_CLOSE_BUTTON`,
 * and a table that doesn't come back within 30 seconds as `TABLE_NOT_BACK`; the table's rows are
 * read last (`tableRowsFailure`). With no run listed there is nothing to open, and the note says so.
 */
export async function runsInListColumn(context: StepContext): Promise<StepOutcome> {
  if (!(await foundWithin(context, runsColumnParts.list, waitMs))) {
    return {
      passed: false,
      code: "NO_RUNS_LIST",
      note: "The window's list column shows no Runs list.",
    };
  }
  if ((await context.driver.count(runsColumnParts.inPage)) > 0) {
    return {
      passed: false,
      code: "TWO_LIST_COLUMNS",
      note: "The Runs page draws a list column beside the window's list column.",
    };
  }
  if ((await context.driver.count(runsColumnParts.firstRow)) === 0) {
    return { passed: true, note: "The workspace lists no run, so no run was opened." };
  }
  await context.driver.click(runsColumnParts.firstRow);
  if (!(await foundWithin(context, runsColumnParts.runInPane, waitMs))) {
    return {
      passed: false,
      code: "RUN_NOT_IN_PANE",
      note: "The first run in the window's list column didn't show in the page's content pane.",
    };
  }
  if ((await context.driver.count(runCanvasParts.dockedCard)) === 0) {
    return {
      passed: false,
      code: "RUN_NOT_ON_CANVAS",
      note: `The run in the content pane has no docked card headed ${runCanvasText.everyStep.text}, so it isn't on its workflow's canvas.`,
    };
  }
  return (await canvasLookFailure(context)) ?? closesRun(context);
}

/**
 * Closes the run in the content pane with its ✕, waits for the runs table to come back, and reads
 * that its rows lie flat on the pane.
 */
async function closesRun(context: StepContext): Promise<StepOutcome> {
  if ((await context.driver.count(runsColumnParts.closeRun)) === 0) {
    return {
      passed: false,
      code: "NO_CLOSE_BUTTON",
      note: "The run in the content pane has no close button in its header.",
    };
  }
  await context.driver.click(runsColumnParts.closeRun);
  if (!(await foundWithin(context, runsColumnParts.tableInPane, waitMs))) {
    return {
      passed: false,
      code: "TABLE_NOT_BACK",
      note: "The runs table didn't come back in the content pane after the run's close button.",
    };
  }
  return (await tableRowsFailure(context, runsColumnParts.tableInPane)) ?? { passed: true };
}
