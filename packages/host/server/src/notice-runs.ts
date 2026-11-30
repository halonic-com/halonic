// What a served page needs for the Inbox's Notices (requirement `server.notice-runs`, HAL-17819):
// the routine runs that failed or finished lately, the runs the budget stopped, what the
// workspace calls their routines and workflows, and the monthly budget with this month's spend.
// A served page can't read the run logs or the workspace's files itself.

import { monthOf, monthStartOf } from "@halonicjs/app";
import type { RunSummary } from "@halonicjs/events";
import type { Clock, RunStore } from "@halonicjs/ports";
import type { ErrorLog } from "./api.ts";

/** What the notices list needs to know about the workspace. */
export interface NoticeFacts {
  /** A routine's name by its key, the `trigger.routineId` of its runs; `undefined` when it is gone. */
  routineName(key: string): string | undefined;
  /** A hub's workflow's name; `undefined` when the workspace has no such workflow. */
  workflowName(hubId: string, workflowId: string): string | undefined;
  /** The workspace's monthly budget, or `undefined` with none. */
  readonly monthlyBudget: number | undefined;
  /** The currency of its budgets, such as `EUR`. */
  readonly currency: string;
}

/** The path of the notices list. */
export const noticeRunsPath = "/api/notice-runs";

/** The most runs the notices list answers; `truncated` says when there were more. */
export const maxNoticeRuns = 500;

/** How many days back the list reaches, so a failure from the last day of a month still shows on the first. */
const noticeDays = 31;

const dayMs = 24 * 60 * 60 * 1000;

/** What {@link noticeRunsAnswer} reads. */
export interface NoticeRunsParts {
  readonly runStore: Pick<RunStore, "list">;
  readonly clock: Clock;
  readonly errorLog: ErrorLog;
  /** The workspace's names and budget; without it the list names nothing and has no budget. */
  readonly noticeFacts: (() => Promise<NoticeFacts>) | undefined;
}

/**
 * Whether a run can make a notice: a top-level run that ended, failed or finished, that a
 * routine started or the budget stopped. A finished routine run says a failure was fixed since.
 */
function isNoticeRun(run: RunSummary): boolean {
  if (run.kind !== "run" || run.parentRunId !== null || run.endedAt === null) return false;
  if (run.status !== "failed" && run.status !== "completed") return false;
  return run.trigger?.routineId !== undefined || run.reason === "budget";
}

function newestStartFirst(a: RunSummary, b: RunSummary): number {
  if (a.startedAt === b.startedAt) return 0;
  return a.startedAt < b.startedAt ? 1 : -1;
}

/** The names the listed runs need, and no others, so a list never shows another person's routines. */
function namesOf(runs: readonly RunSummary[], facts: NoticeFacts | undefined) {
  const routines = new Map<string, string>();
  const workflows = new Map<string, string>();
  for (const run of runs) {
    const key = run.trigger?.routineId;
    const routine = key === undefined ? undefined : facts?.routineName(key);
    if (key !== undefined && routine !== undefined) routines.set(key, routine);
    const workflow = facts?.workflowName(run.hubId, run.workflowId);
    if (workflow !== undefined) workflows.set(`${run.hubId}/${run.workflowId}`, workflow);
  }
  // `fromEntries` over a Map, so a key such as `__proto__` is only ever a key.
  return { routines: Object.fromEntries(routines), workflows: Object.fromEntries(workflows) };
}

/** The facts, or `undefined` when there are none or they can't be read: the list itself never fails for them. */
async function readFacts(parts: NoticeRunsParts): Promise<NoticeFacts | undefined> {
  try {
    return await parts.noticeFacts?.();
  } catch (error) {
    parts.errorLog.record(error);
    return undefined;
  }
}

/**
 * `GET /api/notice-runs`: the notice runs that `keep` keeps, newest start first, at most
 * {@link maxNoticeRuns}, with their names, the monthly budget and this month's spend. The spend
 * is every run of the store this month, not only the kept ones: the budget is the workspace's.
 * A month is the calendar month (UTC) a run started in, as the engine's budget stop counts it.
 */
export async function noticeRunsAnswer(
  parts: NoticeRunsParts,
  keep: (run: RunSummary) => Promise<boolean> = async () => true,
): Promise<Response> {
  const now = parts.clock.now();
  const month = monthOf(now.toISOString());
  const reach = now.getTime() - noticeDays * dayMs;
  const since = new Date(Math.min(reach, Date.parse(monthStartOf(month)))).toISOString();
  const lately = await parts.runStore.list({ startedSince: since });
  const monthSpent = lately
    .filter((run) => run.kind === "run" && monthOf(run.startedAt) === month)
    .reduce((total, run) => total + run.cost, 0);
  const runs: RunSummary[] = [];
  let truncated = false;
  for (const run of lately.filter(isNoticeRun).sort(newestStartFirst)) {
    if (!(await keep(run))) continue;
    if (runs.length === maxNoticeRuns) {
      truncated = true;
      break;
    }
    runs.push(run);
  }
  const facts = await readFacts(parts);
  return Response.json({
    runs,
    names: namesOf(runs, facts),
    budget: {
      ...(facts?.monthlyBudget === undefined ? {} : { monthly: facts.monthlyBudget }),
      ...(facts === undefined ? {} : { currency: facts.currency }),
      monthSpent,
    },
    ...(truncated ? { truncated: true } : {}),
  });
}
