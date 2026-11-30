import { Button, CloseIcon, EmptyState, SkeletonBar } from "@halonicjs/studio-kit";
import type { WorkflowProblem } from "../api.ts";
import type { View } from "../canvas/geometry.ts";
import { ReviewMarksBand } from "../review/workflow-review.tsx";
import type { ShownRun } from "../start/run-strip.ts";
import { startWords } from "../start/start-words.ts";
import { pageWords } from "./page-words.ts";
import type { useWorkflow } from "./use-workflow.tsx";
import { type CanvasEdit, type CanvasFocus, WorkflowCanvas } from "./workflow-canvas.tsx";

/** Props for {@link FlowView}. */
export interface FlowViewProps {
  readonly load: ReturnType<typeof useWorkflow>["load"];
  readonly retry: () => void;
  readonly hubId: string;
  readonly id: string;
  readonly name: string;
  readonly openStep: string | undefined;
  /** What the checks found in the workflow: each step's card shows its own (flow-workflows 4.4). */
  readonly problems: readonly WorkflowProblem[];
  /** The shown run's strip and the step it failed in (D8); absent when no run is shown. */
  readonly strip: ShownRun | undefined;
  readonly onClearStrip: () => void;
  readonly onSelectStep: (stepId: string) => void;
  /** How the canvas's toolbar changes the workflow; absent where it can't. */
  readonly edit: CanvasEdit | undefined;
  /** The step picked on the page; the canvas's selection follows it when a card closes. */
  readonly pickedStep: string | undefined;
  /** The steps the page was opened to outline (flow-workflows 9); absent is none. */
  readonly outlined?: readonly string[] | undefined;
  /** Why they are outlined, shown over the canvas while they are (C618); absent shows nothing. */
  readonly outlineLine?: string | undefined;
  /** A card is docked at the right, over the canvas's old right edge. */
  readonly docked: boolean;
  /** A click on the canvas's background: the picked step's card closes. */
  readonly onClearStep: () => void;
  /** Where focus goes on the canvas, once the picked step was removed. */
  readonly focus: CanvasFocus | undefined;
  readonly kept: { readonly of: string; readonly view: View } | undefined;
  readonly onView: (next: View) => void;
  /** A guide's caption under the drawing, shown while a run shows, such as the first run's "Each box is…". */
  readonly caption?: string | undefined;
}

/** The Flow tab's content: the canvas, a skeleton when the file is slow, or why it couldn't be read. */
export function FlowView({
  load,
  retry,
  hubId,
  id,
  name,
  openStep,
  problems,
  strip,
  onClearStrip,
  onSelectStep,
  edit,
  pickedStep,
  outlined,
  outlineLine,
  docked,
  onClearStep,
  focus,
  kept,
  onView,
  caption,
}: FlowViewProps) {
  const workflowKey = `${hubId}/${id}`;
  return (
    <>
      {strip && (
        <p className="flex items-center justify-between gap-3 border-b border-border px-6 py-2 text-small">
          {strip.line}
          <Button
            variant="ghost"
            size="sm"
            icon={<CloseIcon />}
            label={startWords.clearStrip}
            onClick={onClearStrip}
          />
        </p>
      )}
      {outlineLine !== undefined && (
        <p className="flex flex-wrap items-baseline gap-x-3 border-b border-border px-6 py-2 text-small">
          {outlineLine}
          <span className="text-fg-muted">{pageWords.outlineClears}</span>
        </p>
      )}
      <ReviewMarksBand picked={pickedStep} />
      {load.kind === "ready" && load.value.id === id && load.value.hubId === hubId && (
        <WorkflowCanvas
          key={`${workflowKey}/${openStep}`}
          workflow={load.value}
          selectedStep={openStep}
          problems={problems}
          failedStep={strip?.failedStep}
          route={strip?.route}
          marks={strip?.marks}
          active={strip?.active}
          saved={kept?.of === workflowKey ? kept.view : undefined}
          onView={onView}
          onSelectStep={onSelectStep}
          edit={edit}
          picked={pickedStep}
          outlined={outlined}
          docked={docked}
          onBackgroundClick={onClearStep}
          focus={focus}
        />
      )}
      {caption !== undefined && strip !== undefined && load.kind === "ready" && (
        <p className="border-t border-border px-6 py-2 text-small text-fg-muted">{caption}</p>
      )}
      {load.kind === "failed" && (
        <EmptyState
          tone="error"
          title={pageWords.loadFailedTitle}
          description={load.reason}
          action={{ label: pageWords.tryAgain, onClick: retry, busy: load.retrying }}
        />
      )}
      {load.kind === "loading" && load.skeleton && (
        <div role="status" className="flex flex-1 flex-col gap-4 p-6">
          <span className="sr-only">{pageWords.loading(name)}</span>
          <div className="flex gap-6">
            <SkeletonBar kind="value" />
            <SkeletonBar kind="value" />
          </div>
          {load.slow && (
            <p className="flex items-center gap-3 text-small text-fg-muted">
              {pageWords.stillLoading}
              <Button variant="secondary" size="sm" onClick={retry}>
                {pageWords.tryAgain}
              </Button>
            </p>
          )}
        </div>
      )}
    </>
  );
}
