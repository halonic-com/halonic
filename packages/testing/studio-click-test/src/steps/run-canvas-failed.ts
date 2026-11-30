import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { foundWithin } from "../screen.ts";
import { screenText } from "../words.ts";
import { noticeText } from "./notice-bell.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { runCanvasParts, runCanvasText } from "./run-canvas-look.ts";
import { runsFilterParts } from "./runs-filters.ts";
import { runsColumnParts } from "./runs-list-column.ts";
import { tableRowsOutcome } from "./runs-table-look.ts";
import { inWideWindow } from "./wide-window.ts";

/**
 * A window as wide as a small laptop's: with the sidebar and the list column docked, the content
 * pane is narrower than 720px, where a run keeps the run page (`runs.run-canvas`).
 */
export const narrowPaneWindow = { width: 1024, height: 800 } as const;

/** The failed run's strip and the header above it, in the active tab's content pane. */
export const failedRunParts = {
  strip: `${runCanvasParts.pane}//section[@aria-label='${runCanvasText.runFailed.text}']`,
  header: `${runCanvasParts.pane}//header`,
} as const;

/** How long Runs, a lazy view, may take to draw its list, a run, and a page in a resized pane. */
const waitMs = 30_000;

/** The least height of the failed run's strip, as a waiting run's strip has. */
const stripLeastHeight = 48;

/**
 * The step for a failed run on its canvas (HAL-21965): in a wide window it opens Runs and reads
 * that the runs table's rows lie flat on the pane (`runs.runs-table-rows`), while Support reply's
 * and Weekly report's runs are both today. It then filters the list to Weekly report, whose run
 * the notice bell's step made fail, and opens it. The canvas shows the run's failed banner as a
 * strip across the pane under its header (`runs.run-canvas-looks`). Then the window is made 1024
 * wide, where the content pane is narrower than 720px, and the run shows on the run page with its
 * own `h1` instead (`runs.run-canvas`).
 */
export const runCanvasFailed: Step = {
  id: "run-canvas-failed",
  title:
    "The runs table's rows lie flat, a failed run on its canvas shows its banner as a strip under the header, and a narrow pane shows the run page",
  requirements: ["runs.runs-table-rows", "runs.run-canvas-looks", "runs.run-canvas"],
  // The notice bell's step leaves the demo's one failed run, Weekly report's.
  needs: ["notice-bell"],
  run: (context) => inWideWindow(context, () => opensFailedRun(context)),
};

async function opensFailedRun(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, screenText.runs.text))) {
    return { passed: false, code: "NO_RUNS", note: "Runs didn't open from Places." };
  }
  if (!(await foundWithin(context, runsFilterParts.textFilter, waitMs))) {
    return { passed: false, code: "NO_RUNS_LIST", note: "The Runs list has no text filter." };
  }
  if (!(await foundWithin(context, runsColumnParts.tableInPane, waitMs))) {
    const note = "The content pane shows no runs table.";
    return { passed: false, code: "NO_RUNS_TABLE", note };
  }
  const rows = await tableRowsOutcome(context, runsColumnParts.tableInPane);
  if (!rows.passed) return rows;
  const outcome = await opensWeeklyReport(context);
  return outcome.passed && rows.note !== undefined ? { ...outcome, note: rows.note } : outcome;
}

/** Filters the list to Weekly report, opens its failed run and reads it on its canvas. */
async function opensWeeklyReport(context: StepContext): Promise<StepOutcome> {
  await context.driver.type(runsFilterParts.textFilter, noticeText.weeklyReport.text);
  if (!(await foundWithin(context, runsColumnParts.firstRow, waitMs))) {
    const note = `The Runs list has no ${noticeText.weeklyReport.text} run to open.`;
    return { passed: false, code: "NO_FAILED_RUN", note };
  }
  await context.driver.click(runsColumnParts.firstRow);
  if (!(await foundWithin(context, runCanvasParts.dockedCard, waitMs))) {
    const note = `${noticeText.weeklyReport.text}'s run didn't show on its workflow's canvas.`;
    return { passed: false, code: "RUN_NOT_ON_CANVAS", note };
  }
  return (await failedStripFailure(context)) ?? showsRunPage(context);
}

/**
 * The failed banner as a strip across the pane: as wide as the header above it, from the same
 * left edge, and at least 48px high. `undefined` when it is, else the failure.
 */
export async function failedStripFailure(context: StepContext): Promise<StepOutcome | undefined> {
  if (!(await foundWithin(context, failedRunParts.strip, waitMs))) {
    const note = `The failed run's canvas shows no "${runCanvasText.runFailed.text}" strip.`;
    return { passed: false, code: "NO_FAILED_STRIP", note };
  }
  const [strip, header] = await Promise.all([
    context.driver.rect(failedRunParts.strip),
    context.driver.rect(failedRunParts.header),
  ]);
  if (Math.abs(strip.x - header.x) > 1 || Math.abs(strip.width - header.width) > 1) {
    const note = `The strip is ${strip.width} wide from ${strip.x}; the header above it ${header.width} from ${header.x}.`;
    return { passed: false, code: "STRIP_NOT_ACROSS", note };
  }
  if (strip.height >= stripLeastHeight) return undefined;
  const note = `The strip is ${strip.height}px high, under ${stripLeastHeight}px.`;
  return { passed: false, code: "STRIP_TOO_LOW", note };
}

/** Makes the window 1024 wide and waits for the run page's own `h1` in the narrower pane. */
async function showsRunPage(context: StepContext): Promise<StepOutcome> {
  const narrow = await context.driver.setWindowSize(narrowPaneWindow);
  if (await foundWithin(context, runCanvasParts.pageHeading, waitMs)) return { passed: true };
  const note = `In a ${narrow.width} × ${narrow.height} window the run stays on its canvas, with no run page heading.`;
  return { passed: false, code: "RUN_NOT_ON_PAGE", note };
}
