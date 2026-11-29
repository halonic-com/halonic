import { fastTrackLabel } from "../../pr-tools/queue-state.ts";
import type { GitHubGet } from "../../pr-watcher/github.ts";
import type { GitHubQuery } from "../../snapshot/graphql.ts";
import { anySignedApproval, anySignedChangeRequest } from "../signed.ts";
import { type FailedJobText, redKinds } from "./causes.ts";
import type { HeadFact, HistoryFile, PullHistory, PullRun, QueueEvent } from "./history.ts";

/**
 * The GitHub importer for the backtest (HAL-17910): every pull request
 * opened and merged in a time range, with its timeline, its PR CI runs and,
 * for each red run after "ready", why it went red. Read-only; comment and
 * review bodies are read for the signed approval lines and change requests
 * and never kept.
 */

/** The most timeline events one search reads per pull request; a longer timeline is reported. */
const timelineCap = 250;
/** The most pages of 100 runs read per 2-hour window; a fuller window is reported. */
const runPageCap = 10;

export const historyPullsQuery = `query HistoryPulls($q: String!, $after: String) {
  search(query: $q, type: ISSUE, first: 25, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest {
      number createdAt mergedAt headRefName headRefOid
      labels(first: 30) { nodes { name } }
      timelineItems(first: ${timelineCap}, itemTypes: [READY_FOR_REVIEW_EVENT, PULL_REQUEST_COMMIT, HEAD_REF_FORCE_PUSHED_EVENT, ADDED_TO_MERGE_QUEUE_EVENT, REMOVED_FROM_MERGE_QUEUE_EVENT, ISSUE_COMMENT, PULL_REQUEST_REVIEW, LABELED_EVENT]) {
        pageInfo { hasNextPage }
        nodes {
          __typename
          ... on ReadyForReviewEvent { createdAt }
          ... on PullRequestCommit { commit { oid committedDate } }
          ... on HeadRefForcePushedEvent { createdAt afterCommit { oid } }
          ... on AddedToMergeQueueEvent { createdAt }
          ... on RemovedFromMergeQueueEvent { createdAt reason }
          ... on IssueComment { createdAt body }
          ... on PullRequestReview { submittedAt state body }
          ... on LabeledEvent { createdAt label { name } }
        }
      }
    } }
  }
}`;

interface TimelineNode {
  readonly __typename: string;
  readonly createdAt?: string;
  readonly submittedAt?: string;
  readonly state?: string;
  readonly body?: string;
  readonly reason?: string | null;
  readonly commit?: { readonly oid: string; readonly committedDate: string };
  readonly afterCommit?: { readonly oid: string } | null;
  readonly label?: { readonly name: string };
}

/** One pull request as the search answers it. */
export interface HistoryNode {
  readonly number: number;
  readonly createdAt: string;
  readonly mergedAt: string | null;
  readonly headRefName: string;
  readonly headRefOid: string;
  readonly labels: { readonly nodes: readonly { readonly name: string }[] };
  readonly timelineItems: {
    readonly pageInfo?: { readonly hasNextPage: boolean };
    readonly nodes: readonly TimelineNode[];
  };
}

/** A `CI` run of the `pull_request` event, as the REST list gives it. */
export interface RestRun {
  readonly id: number;
  readonly name: string;
  readonly head_branch: string;
  readonly head_sha: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly status: string;
  readonly conclusion: string | null;
}

/** A removal reason as one upper-case word, such as `MERGE_CONFLICT`; null when GitHub gives none. */
function reasonOf(reason: string | null | undefined): string | null {
  const text = (reason ?? "").trim();
  return text === "" ? null : text.toUpperCase().replace(/[^A-Z]+/g, "_");
}

function queueEvents(nodes: readonly TimelineNode[]): QueueEvent[] {
  return nodes.flatMap((node): QueueEvent[] => {
    if (node.__typename === "AddedToMergeQueueEvent" && node.createdAt !== undefined) {
      return [{ at: node.createdAt, kind: "added", reason: null }];
    }
    const reason = reasonOf(node.reason);
    if (node.__typename !== "RemovedFromMergeQueueEvent" || reason === "MERGED") {
      return [];
    }
    return node.createdAt === undefined ? [] : [{ at: node.createdAt, kind: "removed", reason }];
  });
}

/**
 * The heads in push order: every sha a run tested, every force-push's new
 * head and every commit still on the branch that a run tested or that
 * merged. A head's time is its first run or force-push, which come after
 * the push; the commit time, which comes before it, only when neither
 * exists (Julian's review on #7186).
 */
function headsOf(node: HistoryNode, runs: readonly PullRun[]): HeadFact[] {
  const first = new Map<string, { at: string; forced: boolean }>();
  const see = (sha: string, at: string, forced: boolean) => {
    const known = first.get(sha);
    if (known === undefined || at < known.at) {
      first.set(sha, { at, forced: forced || (known?.forced ?? false) });
    } else if (forced) {
      known.forced = true;
    }
  };
  const items = node.timelineItems.nodes;
  for (const item of items) {
    if (item.afterCommit != null && item.createdAt !== undefined) {
      see(item.afterCommit.oid, item.createdAt, true);
    }
  }
  for (const run of runs) {
    see(run.head, run.createdAt, false);
  }
  for (const item of items) {
    if (item.commit?.oid === node.headRefOid && !first.has(item.commit.oid)) {
      see(item.commit.oid, item.commit.committedDate, false);
    }
  }
  return [...first]
    .map(([sha, { at, forced }]) => ({ sha, at, forced }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** A pull request's history from its search node and the runs of its branch; red kinds come later. */
export function pullHistory(node: HistoryNode, branchRuns: readonly RestRun[]): PullHistory | null {
  if (node.mergedAt === null) {
    return null;
  }
  const mergedAt = node.mergedAt;
  const items = node.timelineItems.nodes;
  const runs: PullRun[] = branchRuns
    .filter((run) => run.created_at >= node.createdAt && run.created_at <= mergedAt)
    .map((run) => ({
      head: run.head_sha,
      createdAt: run.created_at,
      completedAt: run.status === "completed" ? run.updated_at : null,
      conclusion: run.conclusion,
      redKinds: [],
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const texts = items.flatMap((item) => {
    const at = item.createdAt ?? item.submittedAt;
    return at === undefined || item.body === undefined ? [] : [{ at, item, body: item.body }];
  });
  return {
    number: node.number,
    fastTrack:
      node.labels.nodes.some((label) => label.name === fastTrackLabel) ||
      items.some((item) => item.label?.name === fastTrackLabel),
    createdAt: node.createdAt,
    readyAt:
      items.find((item) => item.__typename === "ReadyForReviewEvent")?.createdAt ?? node.createdAt,
    mergedAt,
    heads: headsOf(node, runs),
    runs,
    approvals: texts.flatMap(({ at, body }) => {
      const signed = anySignedApproval(body);
      return signed === null ? [] : [{ at, head: signed.sha }];
    }),
    changeRequests: texts
      .filter(
        ({ item, body }) => item.state === "CHANGES_REQUESTED" || anySignedChangeRequest(body),
      )
      .map(({ at }) => at),
    queue: queueEvents(items),
  };
}

/** Runs `work` on each item, `limit` at a time, keeping the order. */
export async function inBatches<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += limit) {
    results.push(...(await Promise.all(items.slice(start, start + limit).map(work))));
  }
  return results;
}

const repoPath = "/repos/halonic-com/halonic";

/**
 * Every `CI` `pull_request` run created in [from, to), in windows small
 * enough for GitHub's 1,000-result cap. It reads the CI workflow's own list:
 * the repository's list holds every workflow and passes the cap.
 */
async function pullRuns(
  get: GitHubGet,
  from: string,
  to: string,
  progress: (line: string) => void,
): Promise<RestRun[]> {
  const runs: RestRun[] = [];
  const hour = 3_600_000;
  for (let start = Date.parse(from); start < Date.parse(to); start += 2 * hour) {
    const window = `${new Date(start).toISOString()}..${new Date(start + 2 * hour - 1000).toISOString()}`;
    for (let page = 1; ; page += 1) {
      const answer = (await get(
        `${repoPath}/actions/workflows/ci.yml/runs?event=pull_request&created=${window}&per_page=100&page=${page}`,
      )) as { workflow_runs: RestRun[] };
      runs.push(...answer.workflow_runs.filter((run) => run.name === "CI"));
      if (answer.workflow_runs.length < 100) {
        break;
      }
      if (page === runPageCap) {
        progress(`${window}: more than ${runPageCap * 100} runs, the rest are not read`);
        break;
      }
    }
  }
  return runs;
}

/** The failed jobs of a run, with the annotations of those that aren't a plain build or test job. */
async function failedJobs(get: GitHubGet, runId: number): Promise<FailedJobText[]> {
  const answer = (await get(
    `${repoPath}/actions/runs/${runId}/jobs?filter=latest&per_page=100`,
  )) as {
    jobs: { id: number; name: string; conclusion: string | null }[];
  };
  const failed = answer.jobs.filter(
    (job) => job.conclusion === "failure" && !job.name.startsWith("ci-ok"),
  );
  return inBatches(failed, 4, async (job) => {
    if (redKinds([{ name: job.name, annotations: [] }])[0] === "build") {
      return { name: job.name, annotations: [] };
    }
    const notes = (await get(`${repoPath}/check-runs/${job.id}/annotations?per_page=100`)) as {
      annotation_level: string;
      title: string | null;
      message: string;
    }[];
    return {
      name: job.name,
      annotations: notes
        .filter((note) => note.annotation_level === "failure")
        .map((note) => ({ title: note.title ?? "", message: note.message })),
    };
  });
}

/** Pull requests opened on or after `from` and merged before `to` (ISO times), with their runs and red kinds. */
export async function importHistory(
  reader: { readonly get: GitHubGet; readonly query: GitHubQuery },
  from: string,
  to: string,
  progress: (line: string) => void = () => {},
): Promise<HistoryFile> {
  const nodes: HistoryNode[] = [];
  for (let day = Date.parse(from.slice(0, 10)); day < Date.parse(to); day += 86_400_000) {
    const date = new Date(day).toISOString().slice(0, 10);
    const q = `repo:halonic-com/halonic is:pr is:merged merged:${date}`;
    for (let after: string | null = null; ; ) {
      const data = (await reader.query(historyPullsQuery, { q, after })) as {
        search: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: HistoryNode[] };
      };
      nodes.push(...data.search.nodes.filter((node) => node.number !== undefined));
      if (!data.search.pageInfo.hasNextPage) {
        break;
      }
      after = data.search.pageInfo.endCursor;
    }
    progress(`${date}: ${nodes.length} merged pull requests so far`);
  }
  const inRange = nodes.filter(
    (node) => node.createdAt >= from && node.mergedAt !== null && node.mergedAt < to,
  );
  for (const node of inRange.filter((each) => each.timelineItems.pageInfo?.hasNextPage)) {
    progress(`#${node.number}: more than ${timelineCap} timeline events, the newest are not read`);
  }
  const runs = await pullRuns(reader.get, from, to, progress);
  progress(`${runs.length} CI pull_request runs`);
  const byBranch = Map.groupBy(runs, (run) => run.head_branch);
  const pulls = inRange.flatMap(
    (node) => pullHistory(node, byBranch.get(node.headRefName) ?? []) ?? [],
  );
  const red = pulls.flatMap((pull) =>
    pull.runs.filter((run) => run.conclusion === "failure" && run.createdAt >= pull.readyAt),
  );
  const ids = new Map(runs.map((run) => [`${run.head_sha} ${run.created_at}`, run.id]));
  progress(`${red.length} red runs after ready: reading their failed jobs`);
  const kinds = await inBatches(red, 6, async (run) =>
    redKinds(await failedJobs(reader.get, ids.get(`${run.head} ${run.createdAt}`) ?? 0)),
  );
  const found = new Map(red.map((run, index) => [run, kinds[index] ?? []]));
  return {
    version: 1,
    from,
    to,
    pulls: pulls.map((pull) => ({
      ...pull,
      runs: pull.runs.map((run) => ({ ...run, redKinds: found.get(run) ?? [] })),
    })),
  };
}
