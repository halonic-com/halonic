import type { GitHubGet } from "../pr-watcher/github.ts";
import type { BoundedCache } from "./facts-cache.ts";
import type { RestRun } from "./facts-runs.ts";
import type { QueueEntry } from "./snapshot.ts";

/**
 * Which runners each queued merge group's jobs have started on, for the
 * batched release (HAL-17914). A merge group's run list says a run is in
 * progress as soon as any of its jobs is, and the hosted jobs (the
 * `Built-on label` run, CI's first jobs) start within seconds while the
 * large-runner jobs still wait. Only a job's own labels tell the two apart.
 */

interface RestJob {
  readonly status: string;
  readonly labels?: readonly string[];
}

/** Job statuses of a job that holds a runner or already ran. */
const startedStatuses = new Set(["in_progress", "completed"]);

/** The runner labels of a run's jobs that have started, on its latest attempt. */
async function startedLabelsOf(get: GitHubGet, repo: string, runId: number): Promise<string[]> {
  const body = (await get(
    `/repos/${repo}/actions/runs/${runId}/jobs?filter=latest&per_page=100`,
  )) as {
    jobs?: RestJob[];
  };
  const labels = (body.jobs ?? [])
    .filter((job) => startedStatuses.has(job.status))
    .flatMap((job) => job.labels ?? []);
  return [...new Set(labels)];
}

/** One run's started labels; a finished run's answer can't change, so it is kept. */
async function runLabelsOf(
  get: GitHubGet,
  repo: string,
  run: RestRun,
  cache: BoundedCache<string[]>,
): Promise<string[]> {
  const key = `${run.id}:${run.run_attempt ?? 1}`;
  const known = cache.get(key);
  if (known !== undefined) {
    return known;
  }
  const read = await startedLabelsOf(get, repo, run.id);
  if (run.status === "completed") {
    cache.set(key, read);
  }
  return read;
}

/**
 * The runner labels of the started jobs of each queued merge group, by group
 * commit; a group with none started is left out. An unfinished run is read
 * again each pass.
 */
export async function groupJobLabelsOf(
  get: GitHubGet,
  repo: string,
  queue: readonly QueueEntry[],
  runs: readonly RestRun[],
  cache: BoundedCache<string[]>,
): Promise<Record<string, string[]>> {
  const labels: Record<string, string[]> = {};
  for (const entry of queue) {
    const head = entry.groupHead;
    if (head === null) {
      continue;
    }
    const started = new Set<string>();
    for (const run of runs.filter((each) => each.head_sha === head)) {
      for (const label of await runLabelsOf(get, repo, run, cache)) {
        started.add(label);
      }
    }
    if (started.size > 0) {
      labels[head] = [...started];
    }
  }
  return labels;
}
