/**
 * The seam an open run's canvas comes through (`RunCanvasService`). It lives in Runs, which shows
 * it, because Workflows, which draws it, already builds on Runs. A `.tsx` file only for `ReactNode`.
 */
import { type ServiceKey, serviceKey } from "@halonicjs/studio-shell";
import type { ReactNode } from "react";
import type { SourcedRun } from "../api.ts";
import type { RunRow } from "../list/run-row.ts";

/** The run an open run's canvas draws, in Runs' own terms (`workflows.run-canvas`). */
export interface RunCanvasProps {
  /** The run's row: its workflow (`hubId`, `workflowId`) and how it stands. */
  readonly row: RunRow;
  /** The run itself: the steps it went through and the one it is in. */
  readonly run: SourcedRun;
  /** The step picked in the run's Every step list, picked on the canvas too; absent is none. */
  readonly selectedStepId?: string | undefined;
  /** Told when a step's card is picked on the canvas. */
  readonly onStep?: ((stepId: string) => void) | undefined;
}

/** Draws a run on its workflow's canvas, read-only: no toolbar and no editing. */
export interface RunCanvasHost {
  /** The canvas for the run, with the path it took and the point of light on its step. */
  render(props: RunCanvasProps): ReactNode;
}

/**
 * The canvas an open run shows on, provided by the Workflows feature, which owns the canvas.
 * Runs reads it as optional: without it, an open run shows the run page.
 */
export const RunCanvasService: ServiceKey<RunCanvasHost> =
  serviceKey<RunCanvasHost>("runs.run-canvas");
