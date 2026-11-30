import { filesWords } from "@halonicjs/studio-feature-files/api";
import type { AgentRoutine, AgentUser } from "../api.ts";
import { pageWords } from "./page-words.ts";

/**
 * The places that use the agent, as the rename line names them (flow-agents 3.1): each workflow
 * step that runs it, named as its card on the canvas names it, then each routine that starts it.
 */
export function renamePlaces(
  users: readonly AgentUser[],
  routines: readonly AgentRoutine[],
): readonly string[] {
  const steps = users.flatMap((user) =>
    (user.stepNames ?? user.stepIds).map((step) => pageWords.placeStep(user.name, step)),
  );
  return [...steps, ...routines.map((routine) => filesWords.ownerRoutine(routine.name))];
}
