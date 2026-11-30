import { paperclipHost } from "../plugin/host.ts";
import type { ProjectRepos } from "../plugin/project-repos.ts";
import { readTaskWatchSettings, type TaskWatchSettings } from "../plugin/task-watch-settings.ts";
import { branchOwner } from "../pr-watcher/decide.ts";
import type { FoundPulls } from "../pr-watcher/discover.ts";
import type { TaskRow } from "../pr-watcher/paperclip.ts";
import type { Snapshot } from "../snapshot/shape.ts";
import {
  type AuthorNudge,
  type AuthorNudgeState,
  authorNudgePass,
  authorNudgeText,
  emptyAuthorNudge,
  type NudgeKind,
  type NudgeTask,
} from "./author-nudge.ts";
import { emptyIdleRole, type IdleRoleState, idleRolePass, idleRoleText } from "./idle-role.ts";
import { load, post, stateKey, type WatchersApi } from "./post.ts";
import {
  emptyReviewerWake,
  type Reviewer,
  type ReviewerWakeState,
  reviewerWakePass,
  reviewerWakeText,
} from "./reviewer-wake.ts";
import { runTaskWatchers } from "./stuck-run.ts";
import { emptyUnhandled, type UnhandledState, unhandledPass, unhandledText } from "./unhandled.ts";

export type { WatchersApi } from "./post.ts";

/**
 * The merge control watchers' run inside each `pr-watch` pass (HAL-17938):
 * the reviewer wake, the 6-hour escalation, the author nudges (HAL-17929)
 * and the idle role check (HAL-19641). They read the pass's snapshot, plugin state and Paperclip's
 * tasks and agents, and send no GitHub request; their only writes are a
 * comment and a wake-up on the chat tasks their settings name or on the task
 * a branch names (set to `todo` first where a nudge needs it), and only once
 * the board turns their dry run off.
 */

/** The watchers' settings, from the plugin config. */
export interface WatchersSettings {
  /** Only log what they would write. On unless the board turns it off. */
  readonly dryRun: boolean;
  /**
   * The task each reviewer is woken on, by their name (Chief, HAL-17940:
   * Liam's chat HAL-45, Julian's HAL-44; Nora's since HAL-19653), by id;
   * empty or missing: no write.
   */
  readonly wakeTasks: Readonly<Record<Reviewer, string>>;
  /** The task UNHANDLED problems go to (Chief's chat, HAL-10), by id; empty: no write. */
  readonly unhandledTask: string;
  /** The board line's task, where an idle role is reported beside Chief's chat (HAL-19641), by id; empty: Chief's chat only. */
  readonly boardLineTask: string;
  /** Branch prefixes merge control can't queue (a workspace company's, the board session's); empty: none. */
  readonly handQueueBranches: readonly string[];
  /** `stuck`, the runaway rule and the reader alert (HAL-18281). */
  readonly tasks: TaskWatchSettings;
}

function text(config: Readonly<Record<string, unknown>>, name: string): string {
  const value = config[name];
  return typeof value === "string" ? value.trim() : "";
}

function textList(config: Readonly<Record<string, unknown>>, name: string): string[] {
  const value = config[name];
  return Array.isArray(value)
    ? value.flatMap((each) => (typeof each === "string" && each.trim() !== "" ? [each.trim()] : []))
    : [];
}

/** Reads the watchers' settings; a missing value means dry run and no task. */
export function readWatchersSettings(config: Readonly<Record<string, unknown>>): WatchersSettings {
  return {
    dryRun: config["mergeWatchersDryRun"] !== false,
    wakeTasks: {
      Liam: text(config, "liamWakeTask"),
      Julian: text(config, "julianWakeTask"),
      Nora: text(config, "noraWakeTask"),
    },
    unhandledTask: text(config, "unhandledTask"),
    boardLineTask: text(config, "boardLineTask"),
    handQueueBranches: textList(config, "handQueueBranches"),
    tasks: readTaskWatchSettings(config),
  };
}

/**
 * Tasks blocked with a blocker set that have a pull request: a known wait,
 * which the 6-hour escalation leaves alone (Chief, HAL-17940).
 */
async function waitingTasks(
  ctx: WatchersApi,
  companyId: string,
  tasks: readonly TaskRow[],
  found: FoundPulls,
): Promise<Set<string>> {
  const waiting = new Set<string>();
  for (const task of tasks) {
    if (task.blocked === true && (found.get(task.identifier) ?? []).length > 0) {
      const relations = await ctx.issues.relations.get(task.id, companyId);
      if (relations.blockedBy.length > 0) {
        waiting.add(task.identifier);
      }
    }
  }
  return waiting;
}

/** What a run needs from the pass. */
export interface WatchersInput {
  readonly companyId: string;
  readonly snapshot: Snapshot;
  /** The repository the reviewer wake watches (`halonic`, the watcher's first). */
  readonly repo: string;
  readonly settings: WatchersSettings;
  readonly tasks: readonly TaskRow[];
  readonly found: FoundPulls;
  /** Each project's repositories, for `stuck`; unset: none known. */
  readonly byProject?: ProjectRepos;
  readonly now: Date;
}

/** The tasks the snapshot's branches name, each with whether its author holds it. */
async function nudgeTasks(ctx: WatchersApi, input: WatchersInput): Promise<Map<string, NudgeTask>> {
  const agents = await ctx.agents.list({ companyId: input.companyId, limit: 500 });
  const agentIds = new Map(agents.map((agent) => [agent.urlKey.toLowerCase(), agent.id]));
  const rows = new Map(input.tasks.map((task) => [task.identifier, task]));
  const tasks = new Map<string, NudgeTask>();
  for (const [identifier, pulls] of input.found) {
    const row = rows.get(identifier);
    const owner = pulls.length > 0 ? branchOwner(pulls[0]?.branch ?? "") : undefined;
    if (row !== undefined && owner !== undefined) {
      const withAuthor =
        row.assigneeAgentId !== null && agentIds.get(owner) === row.assigneeAgentId;
      tasks.set(identifier, { withAuthor, parked: row.parked === true });
    }
  }
  return tasks;
}

/** Whether only the author gets a nudge of each kind; a new kind must decide. */
const authorOnlyKinds: Readonly<Record<NudgeKind, boolean>> = {
  stack_base_merged: true,
  conflict: true,
  review_ready: true,
  needs_hand_queue: false,
};

/**
 * A task's nudges, re-reading its holder first: the pass's tasks were read
 * before the PR watcher's hand-off in the same pass (HAL-22095), and a nudge
 * the author alone gets must not reach a reviewer who holds the task now.
 */
async function stillForHolder(
  ctx: WatchersApi,
  companyId: string,
  row: TaskRow,
  nudges: readonly AuthorNudge[],
): Promise<readonly AuthorNudge[]> {
  if (!nudges.some((nudge) => authorOnlyKinds[nudge.kind])) {
    return nudges;
  }
  const current = await ctx.issues.get(row.id, companyId);
  if (current !== null && current.assigneeAgentId === row.assigneeAgentId) {
    return nudges;
  }
  return nudges.filter((nudge) => !authorOnlyKinds[nudge.kind]);
}

/** Wakes each task its nudges name, one comment per task, or only logs in a dry run. */
async function sendNudges(
  ctx: WatchersApi,
  input: WatchersInput,
  nudges: readonly AuthorNudge[],
): Promise<void> {
  const { companyId, settings } = input;
  const rows = new Map(input.tasks.map((task) => [task.identifier, task]));
  const byTask = Map.groupBy(nudges, (nudge) => nudge.task);
  const paperclip = paperclipHost(ctx, companyId, ctx.state);
  for (const [task, all] of byTask) {
    const row = rows.get(task);
    // Re-read before the dry-run branch too, so a dry run logs what a live pass writes.
    const list = row === undefined ? all : await stillForHolder(ctx, companyId, row, all);
    if (list.length === 0) {
      continue;
    }
    const body = authorNudgeText(list);
    if (settings.dryRun || row === undefined) {
      ctx.logger.info(`Author nudge for ${task} (dry run): ${body}`, { companyId });
      continue;
    }
    const taskId = row.id;
    const key = list
      .map((nudge) => `${nudge.kind}#${nudge.number}@${nudge.head.slice(0, 7)}`)
      .join(",");
    await paperclip.wake(taskId, body, `merge-watchers ${key}`, {
      todo: list.some((nudge) => nudge.todo),
    });
  }
}

/** The author nudges once: who to wake, then the writes, then the state. */
async function runAuthorNudges(ctx: WatchersApi, input: WatchersInput): Promise<void> {
  const { companyId } = input;
  const before = await load<AuthorNudgeState>(ctx, companyId, "author-nudge", emptyAuthorNudge);
  const pass = authorNudgePass(
    input.snapshot.repos.find((listed) => listed.repo === input.repo),
    before,
    { tasks: await nudgeTasks(ctx, input), handQueueBranches: input.settings.handQueueBranches },
  );
  await sendNudges(ctx, input, pass.nudges);
  await ctx.state.set(stateKey(companyId, "author-nudge"), pass.state);
}

/**
 * The idle role check once: reported on Chief's chat (the UNHANDLED task),
 * which wakes Chief, and on the board line, which only gets the comment.
 */
async function runIdleRole(ctx: WatchersApi, input: WatchersInput): Promise<void> {
  const { companyId, settings, now } = input;
  const before = await load<IdleRoleState>(ctx, companyId, "idle-role", emptyIdleRole);
  const agents = await ctx.agents.list({ companyId, limit: 500 });
  const assigned = new Set(input.tasks.flatMap((task) => task.assigneeAgentId ?? []));
  // The plugin reads today's people, like `pr_status`: it has no workspace snapshot's routing.
  const pass = idleRolePass(before, { agents, assigned, routing: undefined, now });
  if (pass.reports.length > 0) {
    const body = idleRoleText(pass.reports);
    const key = `idle-role ${pass.reports.map((report) => `${report.agent}@${report.since}`).join(",")}`;
    const what = "Idle role report";
    await post(ctx, companyId, {
      taskId: settings.unhandledTask,
      body,
      key,
      dryRun: settings.dryRun,
      what,
    });
    if (!settings.dryRun && settings.boardLineTask !== "") {
      await ctx.issues.createComment(settings.boardLineTask, body, companyId);
    }
  }
  await ctx.state.set(stateKey(companyId, "idle-role"), pass.state);
}

/** Runs the watchers once. A failure in one is logged and leaves the others alone. */
export async function runMergeWatchers(ctx: WatchersApi, input: WatchersInput): Promise<void> {
  const { companyId, snapshot, settings, now } = input;
  try {
    const before = await load<ReviewerWakeState>(
      ctx,
      companyId,
      "reviewer-wake",
      emptyReviewerWake,
    );
    const pass = reviewerWakePass(snapshot, input.repo, before, now);
    for (const wake of pass.wakes) {
      const key = wake.pulls.map((pull) => `${pull.number}@${pull.head.slice(0, 7)}`).join(",");
      await post(ctx, companyId, {
        taskId: settings.wakeTasks[wake.reviewer] ?? "",
        body: reviewerWakeText(wake),
        key,
        dryRun: settings.dryRun,
        what: `Reviewer wake for ${wake.reviewer}`,
      });
    }
    await ctx.state.set(stateKey(companyId, "reviewer-wake"), pass.state);
  } catch (error) {
    ctx.logger.error(`Reviewer wake: couldn't run: ${(error as Error).message}`, { companyId });
  }
  try {
    const before = await load<UnhandledState>(ctx, companyId, "unhandled", emptyUnhandled);
    const waiting = await waitingTasks(ctx, companyId, input.tasks, input.found);
    const pass = unhandledPass(snapshot, before, waiting, now);
    if (pass.reports.length > 0) {
      await post(ctx, companyId, {
        taskId: settings.unhandledTask,
        body: unhandledText(pass.reports, now),
        key: now.toISOString(),
        dryRun: settings.dryRun,
        what: "UNHANDLED report",
      });
    }
    await ctx.state.set(stateKey(companyId, "unhandled"), pass.state);
  } catch (error) {
    ctx.logger.error(`UNHANDLED report: couldn't run: ${(error as Error).message}`, { companyId });
  }
  try {
    await runAuthorNudges(ctx, input);
  } catch (error) {
    ctx.logger.error(`Author nudge: couldn't run: ${(error as Error).message}`, { companyId });
  }
  try {
    await runIdleRole(ctx, input);
  } catch (error) {
    ctx.logger.error(`Idle role: couldn't run: ${(error as Error).message}`, { companyId });
  }
  try {
    await runTaskWatchers(ctx, input);
  } catch (error) {
    ctx.logger.error(`Stuck and runaway: couldn't run: ${(error as Error).message}`, { companyId });
  }
}
