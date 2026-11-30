import type {
  EarlyChecks,
  FastPathOptions,
  JobKeys,
  QueueShards,
  SignatureReuse,
} from "./options.ts";
import { displayName, envList, field, findJob, type Job, needsOf, shellText } from "./workflow.ts";

/**
 * Checks that a repo's workflow wires each CI fast-path pattern it opted
 * into (HAL-17911), the way halonic's `ci.yml` does: the rules here are the
 * ones `tooling/check`'s wiring tests hold halonic to, with the job keys
 * taken from the repo's `.github/ci-fast-path.json`.
 */

export type PatternKey = "earlyChecks" | "signatureReuse" | "queueShards";

export interface PatternReport {
  readonly pattern: PatternKey;
  /** `off`: not in the opt-in file; `wired`: nothing missing. */
  readonly state: "off" | "wired" | "missing";
  /** One sentence per missing piece, in the workflow's words. */
  readonly missing: readonly string[];
}

export const PATTERNS: readonly PatternKey[] = ["earlyChecks", "signatureReuse", "queueShards"];

/** Every pattern's report, in the order of `PATTERNS`. */
export function checkWorkflow(
  workflow: string,
  options: FastPathOptions,
): readonly PatternReport[] {
  return PATTERNS.map((pattern) => {
    const missing = missingFor(pattern, workflow, options);
    if (missing === undefined) return { pattern, state: "off", missing: [] };
    return { pattern, state: missing.length === 0 ? "wired" : "missing", missing };
  });
}

function missingFor(
  pattern: PatternKey,
  workflow: string,
  options: FastPathOptions,
): readonly string[] | undefined {
  switch (pattern) {
    case "earlyChecks":
      return options.earlyChecks && checkEarly(workflow, options.jobs, options.earlyChecks);
    case "signatureReuse":
      return options.signatureReuse && checkReuse(workflow, options.jobs, options.signatureReuse);
    case "queueShards":
      return options.queueShards && checkQueueShards(workflow, options.queueShards);
  }
}

/** The jobs every check needs, or what is missing of them. */
function commonJobs(workflow: string, keys: JobKeys, missing: string[]) {
  const ciOk = findJob(workflow, keys.ciOk);
  if (!ciOk) missing.push(`There is no ${keys.ciOk} job.`);
  const failFast = keys.failFast === undefined ? undefined : findJob(workflow, keys.failFast);
  if (keys.failFast !== undefined && !failFast) missing.push(`There is no ${keys.failFast} job.`);
  return { ciOk, failFast };
}

function requireNeed(job: Job | undefined, need: string, missing: string[]): void {
  if (job && !needsOf(job).includes(need)) missing.push(`${job.key} doesn't need ${need}.`);
}

/** The fail-fast job's script must leave these jobs' failures alone. */
function requireIgnored(
  failFast: Job | undefined,
  jobs: readonly (Job | undefined)[],
  missing: string[],
) {
  if (!failFast) return;
  const script = shellText(failFast);
  for (const job of jobs) {
    if (job && !script.includes(displayName(job))) {
      missing.push(
        `${failFast.key} cancels the run when "${displayName(job)}" fails; list it among the jobs it ignores.`,
      );
    }
  }
}

/** Pattern 1, HAL-17892: file-only checks in a job that waits only for the changed areas. */
export function checkEarly(workflow: string, keys: JobKeys, early: EarlyChecks): readonly string[] {
  const missing: string[] = [];
  const { ciOk, failFast } = commonJobs(workflow, keys, missing);
  const job = findJob(workflow, early.job);
  if (!job) return [...missing, `There is no ${early.job} job.`];
  const needs = needsOf(job);
  if (needs.length !== 1 || needs[0] !== keys.changes) {
    missing.push(
      `${job.key} must need only ${keys.changes} (it needs ${needs.join(", ") || "nothing"}).`,
    );
  }
  if (!job.text.includes("HEAD^1") || !job.text.includes(`ref: \${{ steps.base.outputs.sha }}`)) {
    missing.push(
      `${job.key} must check out the merge ref's first parent (HEAD^1) and run that commit's code.`,
    );
  }
  if (!job.text.includes(early.command)) missing.push(`${job.key} doesn't run ${early.command}.`);
  // The command runs in the pull request's checkout; only a path under the
  // base's checkout keeps the pull request's own code from running.
  if (!early.command.includes("$BASE_DIR")) {
    missing.push(
      `${job.key}'s command must run code under $BASE_DIR (the merge base's checkout), not the pull request's.`,
    );
  }
  requireNeed(ciOk, job.key, missing);
  requireIgnored(failFast, [job], missing);
  return missing;
}

/** Pattern 2, HAL-17896: a signature-only push skips the heavy jobs. */
export function checkReuse(
  workflow: string,
  keys: JobKeys,
  reuse: SignatureReuse,
): readonly string[] {
  const missing: string[] = [];
  const { ciOk, failFast } = commonJobs(workflow, keys, missing);
  const job = findJob(workflow, reuse.job);
  if (!job) return [...missing, `There is no ${reuse.job} job.`];
  if (!/^ {4}outputs:\n(?: {6}.*\n)*? {6}run: /m.test(job.text)) {
    missing.push(`${job.key} must answer the reused run's id as its output run.`);
  }
  requireNeed(ciOk, job.key, missing);
  const changes = findJob(workflow, keys.changes);
  if (!changes) {
    missing.push(`There is no ${keys.changes} job.`);
  } else {
    requireNeed(changes, job.key, missing);
    if (!field(changes, "if")?.includes("!cancelled()")) {
      missing.push(
        `${changes.key} must run with !cancelled(), so a broken ${job.key} skips nothing.`,
      );
    }
  }
  const skipWhen = [
    `needs.${job.key}.outputs.run == ''`,
    `needs.${keys.changes}.outputs.reuse == ''`,
  ];
  for (const key of reuse.skips) {
    const skipped = findJob(workflow, key);
    if (!skipped) {
      missing.push(`There is no ${key} job to skip.`);
    } else if (!skipWhen.some((condition) => field(skipped, "if")?.includes(condition))) {
      missing.push(`${key} doesn't skip on a reuse: its if needs ${skipWhen.join(" or ")}.`);
    }
  }
  const mayFail = reuse.mayFail.map((key) => findJob(workflow, key));
  reuse.mayFail.forEach((key, index) => {
    if (!mayFail[index]) missing.push(`There is no ${key} job.`);
  });
  requireIgnored(failFast, mayFail, missing);
  return missing;
}

/** Pattern 3, HAL-17908: the build matrix picks the shorter list outside a pull request. */
export function checkQueueShards(workflow: string, shards: QueueShards): readonly string[] {
  const missing: string[] = [];
  const pullRequest = envList(workflow, shards.pullRequestList);
  const queue = envList(workflow, shards.queueList);
  if (!pullRequest) missing.push(`There is no workflow env list ${shards.pullRequestList}.`);
  if (!queue) missing.push(`There is no workflow env list ${shards.queueList}.`);
  if (pullRequest && queue && !(queue.length > 0 && queue.length < pullRequest.length)) {
    missing.push(
      `${shards.queueList} must have fewer shards than ${shards.pullRequestList} (${queue.length} against ${pullRequest.length}).`,
    );
  }
  const job = findJob(workflow, shards.job);
  if (!job) return [...missing, `There is no ${shards.job} job.`];
  const matrix = /^ {8}shard: (.+)$/m.exec(job.text)?.[1] ?? "";
  if (!matrix.includes("github.event_name == 'pull_request'")) {
    missing.push(
      `${job.key}'s matrix shard must pick its list by github.event_name == 'pull_request'.`,
    );
  }
  for (const name of [...(pullRequest ?? []), ...(queue ?? [])]) {
    if (!matrix.includes(`"${name}"`))
      missing.push(`${job.key}'s matrix doesn't list the shard ${name}.`);
  }
  if (
    !job.text.includes(`${shards.pullRequestList}<<`) ||
    !job.text.includes(`"$${shards.queueList}"`)
  ) {
    missing.push(
      `${job.key} must point ${shards.pullRequestList} at ${shards.queueList} outside a pull request (a step writing it to GITHUB_ENV).`,
    );
  }
  return missing;
}
