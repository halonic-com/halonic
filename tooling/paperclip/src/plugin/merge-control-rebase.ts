import type { PluginLogger, PluginSecretsClient } from "@paperclipai/plugin-sdk";
import { branchUpdateClient } from "../branch-update/write-client.ts";
import type { ActResult, BranchRebaser, MergeControlMode } from "../merge-control/act.ts";
import { rebaseCommand } from "../merge-control/author-wake.ts";
import type { MergeAction } from "../merge-control/state.ts";
import { conflictFilesText, gitHubConflictFiles } from "../pr-watcher/conflict-files.ts";
import { taskOfBranch } from "../pr-watcher/discover.ts";
import type { Fetch, GitHubGet } from "../pr-watcher/github.ts";
import { type HostApi, paperclipHost } from "./host.ts";
import type { SecretRef } from "./stack-rebase-job.ts";

/**
 * Merge control's proactive rebase in the job (HAL-17708): the branch write
 * client, built only in act mode with the board's `mergeControl.rebase` on
 * and the branch credential set, and the wake when GitHub refuses a rebase.
 * The credential is the stack rebase's `branchUpdateToken`, apart from the
 * queue one; it is resolved at each rebase inside the client and never kept
 * in state, logs or errors.
 */

/** What the rebase needs of a pass's settings. */
export interface RebaseSettings {
  readonly mode: MergeControlMode;
  readonly repo: string;
  /** `rules.rebase`: the board's switch, with the branch credential set. */
  readonly on: boolean;
  readonly token: SecretRef | undefined;
}

/** The branch client for this pass, or undefined when it may not rebase. */
export function branchRebaser(
  secrets: Pick<PluginSecretsClient, "resolve">,
  companyId: string,
  settings: RebaseSettings,
  fetch: Fetch,
  get: GitHubGet | undefined,
): BranchRebaser | undefined {
  const ref = settings.token;
  if (settings.mode !== "act" || !settings.on || ref === undefined || get === undefined) {
    return undefined;
  }
  return branchUpdateClient({
    fetch,
    get,
    token: () => secrets.resolve(ref, { companyId }),
    repos: [settings.repo],
  });
}

/** The wake comment for a pull request whose rebase GitHub or the client refused. */
export function failedRebaseText(
  action: Pick<Extract<MergeAction, { kind: "update-branch" }>, "number" | "head">,
  reason: string,
  files: readonly string[],
): string {
  return [
    `Queue manager: #${action.number} (head \`${action.head.slice(0, 9)}\`) conflicts with \`main\` and GitHub couldn't rebase it: ${reason}.${conflictFilesText(files)}`,
    `What to run: \`${rebaseCommand}\`, fix the conflicts, then push. An approval of the old head carries over only when the diff stays the same.`,
  ].join("\n\n");
}

/** The part of the plugin context the wake uses. */
export interface RebaseWakeApi extends HostApi {
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/** What the wake reads from the pass. */
export interface RebaseWakeInput {
  readonly companyId: string;
  readonly repo: string;
  /** The pass's actions and `act`'s results, one per action in the same order. */
  readonly actions: readonly MergeAction[];
  readonly results: readonly ActResult[];
  /** The pass's read-token reader, for the conflicting files; none: the wake goes without them. */
  readonly get: GitHubGet | undefined;
  /** `mergeWatchersDryRun`: only log. */
  readonly dryRun: boolean;
}

/** The files to name, or none when they couldn't be read. */
async function filesOf(
  input: RebaseWakeInput,
  action: Extract<MergeAction, { kind: "update-branch" }>,
  log: (line: string) => void,
): Promise<readonly string[]> {
  if (input.get === undefined) {
    return [];
  }
  try {
    return await gitHubConflictFiles(input.get)({
      repo: input.repo,
      number: action.number,
      head: action.head,
    });
  } catch (error) {
    log(`#${action.number}: couldn't list its conflicting files: ${(error as Error).message}`);
    return [];
  }
}

/** Wakes one author: the task the branch names, to `todo`, with the comment. */
async function wakeOne(
  ctx: RebaseWakeApi,
  input: RebaseWakeInput,
  action: Extract<MergeAction, { kind: "update-branch" }>,
  reason: string,
): Promise<void> {
  const { companyId } = input;
  const info = (line: string) => ctx.logger.info(`Merge control: rebase: ${line}`, { companyId });
  const identifier = taskOfBranch(action.branch);
  const issue = identifier === undefined ? null : await ctx.issues.get(identifier, companyId);
  if (issue === null) {
    info(`#${action.number}: branch ${action.branch} names no task; nobody woken`);
    return;
  }
  const body = failedRebaseText(action, reason, await filesOf(input, action, info));
  if (input.dryRun) {
    info(`#${action.number} -> ${identifier} (dry run): ${reason}`);
    return;
  }
  const key = `merge-control rebase ${action.number}@${action.head}`;
  const woken = await paperclipHost(ctx, companyId).wake(issue.id, body, key, { todo: true });
  info(`#${action.number} -> ${identifier}: ${woken}`);
}

/**
 * One wake for each `update-branch` that failed this pass. `decide` asks
 * once per head, so a head is never woken for twice. A failed wake is logged.
 */
export async function failedRebaseWakes(ctx: RebaseWakeApi, input: RebaseWakeInput): Promise<void> {
  for (const [index, action] of input.actions.entries()) {
    const result = input.results[index];
    if (action.kind !== "update-branch" || result?.outcome !== "failed") {
      continue;
    }
    try {
      await wakeOne(ctx, input, action, result.error ?? "no reason given");
    } catch (error) {
      ctx.logger.error(
        `Merge control: rebase: waking the author of #${action.number} failed: ${(error as Error).message}`,
        { companyId: input.companyId },
      );
    }
  }
}
