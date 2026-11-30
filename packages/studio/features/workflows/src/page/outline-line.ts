import type { WorkflowView } from "../api.ts";
import { pageWords } from "./page-words.ts";
import { nameOf, stepNames } from "./step-names.ts";

/** Why `ids` are outlined, when those still in the file all run one agent; else `undefined`. */
export function outlineLine(workflow: WorkflowView, ids: readonly string[] | undefined) {
  if (ids === undefined) return undefined;
  const steps = workflow.steps.filter((step) => ids.includes(step.id));
  const agent = steps[0]?.agent;
  if (agent === undefined || steps.some((step) => step.agent !== agent)) return undefined;
  const name = workflow.agents?.find((one) => one.id === agent)?.name ?? agent;
  // As the cards read them, and the arrows' announcements do (C595-32, C617-4).
  const names = stepNames(workflow.steps);
  return pageWords.outlined(
    steps.map((step) => nameOf(names, step.id)),
    name,
  );
}
