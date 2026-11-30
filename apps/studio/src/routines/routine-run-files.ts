import type { KindName } from "@halonicjs/format";
import type { RoutineTarget } from "@halonicjs/studio-feature-routines/api";
import {
  filesOf,
  type LoadedFileOf,
  type LoadedWorkspace,
  placeOf,
  workflowUses,
} from "@halonicjs/workspace";

/** The kinds whose files no run loads, as `errorsStoppingRun` has them (HAL-15637). */
const notLoadedByRuns: ReadonlySet<KindName> = new Set<KindName>(["workflowTest", "routine"]);

/**
 * Whether a run of what a routine starts loads the file at a workspace path: the target's
 * workflow, the workflows and agents it uses and their subagents (`workflowUses`), or the target
 * agent and its subagents, and any other
 * placed file of the target's hub or the workspace's root, such as the hub's file, a provider or
 * `models.yaml`. Another hub's files, routines, tests and files no kind places, such as a README,
 * are not. Make live puts those of them that are in no version yet in Create version (HAL-22233).
 *
 * @example
 * const loads = runLoadsOf(workspace, { kind: "workflow", hubId: "acme", id: "reply", input: "{}" });
 * loads("hubs/acme/workflows/reply.workflow.yaml"); // true
 */
export function runLoadsOf(
  workspace: LoadedWorkspace,
  target: RoutineTarget,
): (path: string) => boolean {
  const { hubId } = target;
  const hubAgents = filesOf(workspace, "agent").filter((file) => file.hub === hubId);
  const uses =
    target.kind === "workflow"
      ? workflowUses(workspace, { hubId, workflowId: target.id })
      : { workflows: [], agents: withSubagents(target.id, hubAgents), subagents: [] };
  const workflows = new Set(uses.workflows);
  const agents = new Set([...uses.agents, ...uses.subagents]);
  const usedPaths = new Set([
    ...filesOf(workspace, "workflow")
      .filter((file) => file.hub === hubId && workflows.has(file.value.id))
      .map((file) => file.path),
    ...hubAgents.filter((file) => agents.has(file.value.id)).map((file) => file.path),
  ]);
  return (path) => {
    const place = placeOf(path);
    if (place === undefined || notLoadedByRuns.has(place.kind)) return false;
    if (place.kind === "workflow" || place.kind === "agent") return usedPaths.has(path);
    return place.hub === hubId || place.hub === null;
  };
}

/**
 * The agent `id` and its subagents, and theirs, all the way down, each once, as `workflowUses`
 * reaches them for a workflow's agents. An agent with no loaded file adds none.
 */
function withSubagents(id: string, hubAgents: readonly LoadedFileOf<"agent">[]): string[] {
  const reached = [id];
  for (const next of reached) {
    const file = hubAgents.find((one) => one.value.id === next);
    for (const subagent of file?.value.subagents ?? []) {
      if (!reached.includes(subagent)) reached.push(subagent);
    }
  }
  return reached;
}
