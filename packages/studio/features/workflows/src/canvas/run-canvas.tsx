import type { RunCanvasProps, RunsSource } from "@halonicjs/studio-feature-runs/api";
import { EmptyState, SkeletonBar } from "@halonicjs/studio-kit";
import { useMemo } from "react";
import type { WorkflowsHost } from "../api.ts";
import { pageWords } from "../page/page-words.ts";
import { useWorkflow } from "../page/use-workflow.tsx";
import { WorkflowCanvas } from "../page/workflow-canvas.tsx";
import { shownRun } from "../start/run-strip.ts";

/** Props for {@link RunCanvas}: the run Runs asks for, and where the workflow and its words come from. */
export interface RunCanvasViewProps extends RunCanvasProps {
  readonly host: WorkflowsHost;
  readonly source: RunsSource;
}

/**
 * One run on its workflow's canvas, read-only (`workflows.canvas.run-canvas`): no toolbar and no
 * editing, with the path it took in `accent`, a status dot on each step it reached and the point
 * of light on the step it is in, drawn so both read at once (`workflows.canvas.run-look`). It
 * reads the workflow again when the host says it changed, like the page.
 */
export function RunCanvas({ host, source, row, run, selectedStepId, onStep }: RunCanvasViewProps) {
  const { hubId, workflowId } = row;
  const { load, retry } = useWorkflow(host, { hubId, id: workflowId });
  const shown = useMemo(
    () => shownRun(row, run, source.workflow(hubId, workflowId)),
    [row, run, source, hubId, workflowId],
  );
  if (load.kind === "failed") {
    return (
      <EmptyState
        tone="error"
        title={pageWords.loadFailedTitle}
        description={load.reason}
        action={{ label: pageWords.tryAgain, onClick: retry, busy: load.retrying }}
      />
    );
  }
  if (load.kind !== "ready") {
    return (
      <div role="status" className="flex flex-1 flex-col gap-4 p-6">
        <span className="sr-only">{pageWords.loading(row.workflow)}</span>
        {load.skeleton && <SkeletonBar kind="value" />}
      </div>
    );
  }
  return (
    <WorkflowCanvas
      // A different run fits the canvas again.
      key={`${hubId}/${workflowId}/${run.summary.id}`}
      workflow={load.value}
      look="run"
      failedStep={shown.failedStep}
      route={shown.route}
      marks={shown.marks}
      active={shown.active}
      // The canvas starts on Runs' pick, then follows each change of it. Only `picked`: a card
      // given as `selectedStep` takes focus, which belongs to the step panel Runs opens with it.
      picked={selectedStepId}
      onSelectStep={onStep}
    />
  );
}
