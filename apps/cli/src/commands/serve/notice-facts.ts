import { defaultCurrency, hubWorkflows, routineClocks, workflowIn } from "@halonicjs/app";
import type { NoticeFacts } from "@halonicjs/host-server";
import { filesOf, type LoadedWorkspace } from "@halonicjs/workspace";

/**
 * What the server's notices list reads from the served workspace (requirement
 * `cli.commands.serve.notice-facts`): each routine's and workflow's name and the monthly budget
 * with its currency, from the files of the live version at every request, as the desktop's
 * Inbox reads them.
 *
 * @param workspace reads the live version on each call, as the waiting list's facts do
 */
export function workspaceNoticeFacts(
  workspace: () => Promise<LoadedWorkspace>,
): () => Promise<NoticeFacts> {
  return async () => {
    const loaded = await workspace();
    const routines = routineClocks(loaded);
    const workflows = hubWorkflows(loaded);
    const budget = filesOf(loaded, "workspace")[0]?.value.budget;
    return {
      routineName: (key) => routines.get(key)?.name,
      workflowName: (hubId, workflowId) => workflowIn(workflows, hubId, workflowId)?.name,
      monthlyBudget: budget?.monthly,
      currency: budget?.currency ?? defaultCurrency,
    };
  };
}
