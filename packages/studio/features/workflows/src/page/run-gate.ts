import type { SandboxStart } from "@halonicjs/studio-feature-runs/api";
import type { ButtonUnavailable } from "@halonicjs/studio-kit";
import type { ProgramStep } from "./program-steps-line.tsx";

/** What the workflow page's Run and its can't-run Callout need (requirement `workflows.page.cant-run`). */
export interface RunGate {
  /** The steps that start a program, which the Callout's last line names. */
  readonly programSteps: readonly ProgramStep[];
  readonly sandbox: SandboxStart;
  /** The `id` of the Callout's first line, which describes Run while it is unavailable. */
  readonly cantRunId: string;
  /**
   * Run's `unavailable` while the sandbox can't start; `undefined` while it can, and while its
   * first check hasn't answered, when the start card's **Start run** waits for it.
   */
  readonly unavailable: ButtonUnavailable | undefined;
}

/**
 * Run's `unavailable` from every reason that holds, such as the workflow's errors, the sandbox's
 * and the files' refusal
 * (`workflows.start.start-run`): unavailable while any holds, and described by each first line, in
 * the order the page shows them. `undefined` while none holds.
 */
export function unavailableFor(
  ...reasons: readonly (ButtonUnavailable | undefined)[]
): ButtonUnavailable | undefined {
  const ids = reasons.flatMap((one) => (one === undefined ? [] : [one.reason]));
  return ids.length === 0 ? undefined : { reason: ids.join(" ") };
}
