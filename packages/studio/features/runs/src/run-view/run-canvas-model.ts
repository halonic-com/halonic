// What the run's canvas pane (`runs.run-canvas`) works out before it draws: the header's line,
// whether its banner is the needs-you strip, and which step of the workflow an Every step entry is.

import { runSteps } from "@halonicjs/app";
import type { RunEvent, RunSummary } from "@halonicjs/events";
import type { SourcedRun } from "../api.ts";
import { type RunRow, runRow } from "../list/run-row.ts";
import { lineSeparator, runPageWords } from "../run-words.ts";
import { type RunBanner, type RunPageContext, runBanner, runHeader } from "./run-page-model.ts";

/** The run's row, as the canvas reads it: the header needs no routine, so neither does this. */
export function canvasRowOf(run: SourcedRun, context: RunPageContext): RunRow {
  return runRow(run, { ...context, routine: undefined });
}

/**
 * The pane header's line: "Run 01jd8q · today 10:40 · updates live", the run's number before
 * the run page's own line, as the header's title is what ran.
 */
export function canvasHeaderLine(run: SourcedRun, context: RunPageContext): string {
  const header = runHeader(run, context);
  return [runPageWords.title(canvasRowOf(run, context).shortId), header.line].join(lineSeparator);
}

/** The banner a run that waits on the person shows as the strip across the pane; else none. */
export function needsYouBanner(
  run: SourcedRun,
  context: RunPageContext,
): Extract<RunBanner, { kind: "callout" }> | undefined {
  const banner = runBanner(run, context);
  return banner?.kind === "callout" && banner.action?.kind === "review-in-inbox"
    ? banner
    : undefined;
}

/** The workflow step an Every step entry (`step-<n>`) is, or `undefined` for none. */
export function stepIdOfEntry(
  log: readonly RunEvent[],
  summary: RunSummary,
  entryId: string | undefined,
): string | undefined {
  const index = Number(entryId?.match(/^step-(\d+)$/)?.[1] ?? Number.NaN);
  return Number.isNaN(index) ? undefined : runSteps(log, summary)[index]?.stateId;
}
