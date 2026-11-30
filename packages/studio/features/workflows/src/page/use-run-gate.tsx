import type { SandboxStartCheck } from "@halonicjs/app";
import { useSandboxStart } from "@halonicjs/studio-feature-runs/api";
import { useId } from "react";
import type { WorkflowLoad } from "./load-store.ts";
import { programStepsOf } from "./program-steps-line.tsx";
import type { RunGate } from "./run-gate.ts";

/**
 * Whether the workflow page's Run can start a run: it needs the sandbox only when a step starts a
 * program, which it knows once the workflow is read. A check that refuses makes it unavailable
 * (checklist 3.1). While the agent host starts, Run stays on and opens the start card, whose
 * **Start run** waits for the first check (HAL-21951).
 */
export function useRunGate(
  load: WorkflowLoad,
  canStart: boolean,
  check: SandboxStartCheck | undefined,
): RunGate {
  const programSteps = programStepsOf(load.kind === "ready" ? load.value : undefined);
  const sandbox = useSandboxStart(check, canStart && programSteps.length > 0);
  const cantRunId = useId();
  return {
    programSteps,
    sandbox,
    cantRunId,
    unavailable: sandbox.blocksRun ? { reason: cantRunId } : undefined,
  };
}
