import { finished } from "../pr-watcher/parent-block.ts";
import type { Snapshot } from "../snapshot/shape.ts";
import { load, post, stateKey, type WatchersApi } from "./post.ts";
import type { WatchersInput } from "./run.ts";
import {
  emptyRunaway,
  emptyStuck,
  type ReadFacts,
  type RunawayState,
  runawayPass,
  runawayText,
  type SnapshotFacts,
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

/** What the pass's snapshot says about one task, at no cost. */
function snapshotFacts(input: WatchersInput): (task: WatchedTask) => SnapshotFacts {
  const { snapshot, found } = input;
  const open = openPullKeys(snapshot);
  const unread = new Set((snapshot.unreadRepos ?? []).map((repo) => repo.toLowerCase()));
  const projects = new Map(input.tasks.map((task) => [task.id, task.projectId ?? null]));
  return (task) => {
    const project = projects.get(task.id) ?? null;
    const repos = project === null ? [] : (input.byProject?.get(project) ?? []);
    return {
      openPull: (found.get(task.identifier) ?? []).some((ref) =>
        open.has(`${ref.repo}#${ref.number}`),
      ),
      unreadRepo: repos.some((repo) => unread.has(repo.toLowerCase())),
    };
  };
}

/** Reads one task's blockers and newest comments; a failed read is logged and gives undefined. */
function readFacts(
  ctx: WatchersApi,
  companyId: string,
): (task: WatchedTask) => Promise<ReadFacts | undefined> {
  return async (task) => {
    try {
      const relations = await ctx.issues.relations.get(task.id, companyId);
      const comments = (await ctx.issues.listComments(task.id, companyId))
        .map((comment) => new Date(comment.createdAt).toISOString())
        .toSorted()
        .slice(-newestComments);
      return {
        openBlocker: relations.blockedBy.some((blocker) => !finished.has(blocker.status)),
        newestCommentAt: comments.at(-1),
      };
    } catch (error) {
      ctx.logger.error(`Stuck: couldn't read ${task.identifier}: ${(error as Error).message}`, {
        companyId,
      });
      return undefined;
    }
  };
}

/** Runs `stuck`, then the runaway rule; each reports once to the Improvements task. A failure in one leaves the other alone. */
export async function runTaskWatchers(ctx: WatchersApi, input: WatchersInput): Promise<void> {
  try {
    await runStuck(ctx, input);
  } catch (error) {
    ctx.logger.error(`Stuck: couldn't run: ${(error as Error).message}`, {
      companyId: input.companyId,
    });
  }
  await runRunaway(ctx, input);
}

async function runStuck(ctx: WatchersApi, input: WatchersInput): Promise<void> {
  const { companyId, settings, now } = input;
  const { improvementsTask, stuckHours } = settings.tasks;
  const stuckBefore = await load<StuckState>(ctx, companyId, "stuck", emptyStuck);
  const stuck = await stuckPass(stuckBefore, {
    tasks: input.tasks,
    seen: snapshotFacts(input),
    read: readFacts(ctx, companyId),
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
}

async function runRunaway(ctx: WatchersApi, input: WatchersInput): Promise<void> {
  const { companyId, settings, now } = input;
  const { improvementsTask, runawayRunsPerDay } = settings.tasks;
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
