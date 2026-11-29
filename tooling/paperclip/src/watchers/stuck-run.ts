import { finished } from "../pr-watcher/parent-block.ts";
import type { Snapshot } from "../snapshot/shape.ts";
import { load, post, stateKey, type WatchersApi } from "./post.ts";
import type { WatchersInput } from "./run.ts";
import {
  emptyRunaway,
  emptyStuck,
  type RunawayState,
  runawayPass,
  runawayText,
  type StuckFacts,
  type StuckState,
  stuckPass,
  stuckText,
  type WatchedTask,
} from "./stuck.ts";

/**
 * The `stuck` and runaway watchers once in a `pr-watch` pass (HAL-18281),
 * from the tasks and snapshot the pass already read. Only a task the
 * listing shows idle long enough costs reads: its blockers and its newest
 * comments. Their one write is the report on the Improvements task.
 */

/** How many of a task's newest comments count as its last activity. */
const newestComments = 3;

/** `owner/name#number` of each open pull request in the snapshot. */
function openPullKeys(snapshot: Snapshot): Set<string> {
  return new Set(
    snapshot.repos.flatMap(({ repo, pulls }) =>
      pulls.filter((pull) => pull.state === "open").map((pull) => `${repo}#${pull.number}`),
    ),
  );
}

/** Reads what `stuck` needs about one task. */
function stuckFacts(
  ctx: WatchersApi,
  input: WatchersInput,
): (task: WatchedTask) => Promise<StuckFacts> {
  const { companyId, snapshot, found } = input;
  const open = openPullKeys(snapshot);
  const unread = new Set((snapshot.unreadRepos ?? []).map((repo) => repo.toLowerCase()));
  const projects = new Map(input.tasks.map((task) => [task.id, task.projectId ?? null]));
  return async (task) => {
    const project = projects.get(task.id) ?? null;
    const repos = project === null ? [] : (input.byProject?.get(project) ?? []);
    const relations = await ctx.issues.relations.get(task.id, companyId);
    const comments = (await ctx.issues.listComments(task.id, companyId))
      .map((comment) => new Date(comment.createdAt).toISOString())
      .toSorted()
      .slice(-newestComments);
    return {
      openPull: (found.get(task.identifier) ?? []).some((ref) =>
        open.has(`${ref.repo}#${ref.number}`),
      ),
      unreadRepo: repos.some((repo) => unread.has(repo.toLowerCase())),
      openBlocker: relations.blockedBy.some((blocker) => !finished.has(blocker.status)),
      newestCommentAt: comments.at(-1),
    };
  };
}

/** Runs `stuck`, then the runaway rule; each reports once to the Improvements task. */
export async function runTaskWatchers(ctx: WatchersApi, input: WatchersInput): Promise<void> {
  const { companyId, settings, now } = input;
  const { improvementsTask, stuckHours, runawayRunsPerDay } = settings.tasks;
  const stuckBefore = await load<StuckState>(ctx, companyId, "stuck", emptyStuck);
  const stuck = await stuckPass(stuckBefore, {
    tasks: input.tasks,
    facts: stuckFacts(ctx, input),
    hours: stuckHours,
    now,
  });
  if (stuck.reports.length > 0) {
    await post(ctx, companyId, {
      taskId: improvementsTask,
      body: stuckText(stuck.reports, stuckHours),
      key: `stuck ${now.toISOString()}`,
      dryRun: settings.dryRun,
      what: "Stuck report",
    });
  }
  await ctx.state.set(stateKey(companyId, "stuck"), stuck.state);
  const runawayBefore = await load<RunawayState>(ctx, companyId, "runaway", emptyRunaway);
  const runaway = runawayPass(runawayBefore, {
    tasks: input.tasks,
    limit: runawayRunsPerDay,
    now,
  });
  if (runaway.reports.length > 0) {
    await post(ctx, companyId, {
      taskId: improvementsTask,
      body: runawayText(runaway.reports, runawayRunsPerDay),
      key: `runaway ${now.toISOString()}`,
      dryRun: settings.dryRun,
      what: "Runaway report",
    });
  }
  await ctx.state.set(stateKey(companyId, "runaway"), runaway.state);
}
