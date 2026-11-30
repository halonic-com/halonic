import type {
  EarlyChecks,
  FastPathOptions,
  JobKeys,
  QueueShards,
  SignatureReuse,
} from "./options.ts";
import { displayName, envList, findJob } from "./workflow.ts";

/** Where the reuse snippet expects the repo's copy of `signature-reuse.ts`. */
export const REUSE_SCRIPT = ".github/ci/signature-reuse.ts";

/**
 * The workflow YAML a repo pastes in to wire a pattern (HAL-17911), filled
 * in from its opt-in file. Actions are pinned by tag here; a repo that pins
 * by sha (as halonic does) swaps in its own pins.
 */

/** Pattern 1: the early job. Its command runs in the pull request's checkout with the merge base's at `$BASE_DIR`. */
export function earlyChecksSnippet(keys: JobKeys, early: EarlyChecks): string {
  return `  ${early.job}:
    name: File checks (merge base's copy)
    needs: ${keys.changes}
    if: \${{ !cancelled() && github.event_name == 'pull_request' }}
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    permissions:
      contents: read
    env:
      BASE_DIR: \${{ github.workspace }}/base
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
          path: head
          fetch-depth: 2 # the merge commit and its parents, so HEAD^1 can be read
      # The merge ref's first parent is the base commit it was built on. Only
      # that commit's code runs: the pull request's checkout is only read.
      - id: base
        working-directory: head
        run: |
          sha=$(git rev-parse --verify HEAD^1)
          echo "sha=$sha" >> "$GITHUB_OUTPUT"
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
          path: base
          ref: \${{ steps.base.outputs.sha }}
      - name: File checks (merge base's copy)
        working-directory: head
        run: ${early.command}
# Then add ${early.job} to ${keys.ciOk}'s needs${keys.failFast ? `, and "File checks (merge base's copy)" to the jobs ${keys.failFast} ignores` : ""}.
`;
}

/** Pattern 3: the build job's matrix and its first step. The lists themselves are the repo's own. */
export function queueShardsSnippet(
  shards: QueueShards,
  pullRequest: readonly string[],
  queue: readonly string[],
): string {
  const quoted = (names: readonly string[]) => JSON.stringify(names).replaceAll("'", "''");
  return `  ${shards.job}:
    strategy:
      fail-fast: false
      matrix:
        # The names of ${shards.pullRequestList}, or of ${shards.queueList}, in order.
        shard: \${{ fromJSON(github.event_name == 'pull_request' && '${quoted(pullRequest)}' || '${quoted(queue)}') }}
    steps:
      # Outside a pull request the steps below read the queue's list.
      - name: Choose this event's shards
        if: github.event_name != 'pull_request'
        run: |
          {
            echo "${shards.pullRequestList}<<SHARDS_END"
            echo "$${shards.queueList}"
            echo "SHARDS_END"
          } >> "$GITHUB_ENV"
# Each line of ${shards.queueList} joins whole lines of ${shards.pullRequestList}, so both build the same packages.
`;
}

/** A YAML single-quoted string. */
const quotedYaml = (text: string) => `'${text.replaceAll("'", "''")}'`;

/**
 * Pattern 2: the reuse job, which runs the repo's copy of `signature-reuse.ts`.
 * `names` are the run's names for `ci-ok` and the jobs that may fail, as the
 * jobs API lists them.
 */
export function signatureReuseSnippet(
  workflowPath: string,
  keys: JobKeys,
  reuse: SignatureReuse,
  names: { readonly ciOk: string; readonly mayFail: readonly string[] },
): string {
  const mayFail = names.mayFail.map((name) => `\n            ${name}`).join("");
  return `  ${reuse.job}:
    name: Signature-only push
    if: \${{ github.event_name == 'pull_request' && github.event.action == 'synchronize' }}
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    permissions:
      actions: read
      contents: read
    outputs:
      run: \${{ steps.check.outputs.run }}
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
          sparse-checkout: ${REUSE_SCRIPT}
          sparse-checkout-cone-mode: false
      - uses: actions/setup-node@v5
        with:
          node-version: 24
      - id: check
        env:
          GH_TOKEN: \${{ github.token }}
          REPO: \${{ github.repository }}
          BEFORE: \${{ github.event.before }}
          AFTER: \${{ github.event.after }}
          HEAD_REF: \${{ github.head_ref }}
          RUN_ID: \${{ github.run_id }}
          ATTEMPT: \${{ github.run_attempt }}
          DRAFT: \${{ github.event.pull_request.draft }}
          REUSE_NOTE: ${quotedYaml(reuse.note)}
          REUSE_LINE: ${quotedYaml(reuse.line)}
          REUSE_WORKFLOW: ${quotedYaml(workflowPath.split("/").at(-1) ?? workflowPath)}
          REUSE_CI_OK: ${quotedYaml(names.ciOk)}
          REUSE_JOB: Signature-only push
          REUSE_MAY_FAIL: |${mayFail}
        run: node ${REUSE_SCRIPT}
# ${REUSE_SCRIPT} is a copy of halonic's tooling/paperclip/src/ci-fast-path/signature-reuse.ts.
# Then add ${reuse.job} to the needs of ${keys.ciOk} and ${keys.changes}, give ${keys.changes} if: \${{ !cancelled() }},
# and add needs.${reuse.job}.outputs.run == '' to the if of ${reuse.skips.join(", ")}.
`;
}

/** The run's name for a job, or its key when the workflow has no such job yet. */
function nameOf(workflow: string, key: string): string {
  const job = findJob(workflow, key);
  return job ? displayName(job) : key;
}

/** The snippet for each pattern the repo turned on, filled in from its workflow. */
export function snippetsFor(
  options: FastPathOptions,
  workflow: string,
): Partial<Record<"earlyChecks" | "signatureReuse" | "queueShards", string>> {
  const { jobs, earlyChecks, signatureReuse, queueShards } = options;
  const mayFail = [jobs.failFast, ...(signatureReuse?.mayFail ?? [])].filter(
    (key): key is string => key !== undefined,
  );
  return {
    ...(earlyChecks && { earlyChecks: earlyChecksSnippet(jobs, earlyChecks) }),
    ...(signatureReuse && {
      signatureReuse: signatureReuseSnippet(options.workflow, jobs, signatureReuse, {
        ciOk: nameOf(workflow, jobs.ciOk),
        mayFail: mayFail.map((key) => nameOf(workflow, key)),
      }),
    }),
    ...(queueShards && {
      queueShards: queueShardsSnippet(
        queueShards,
        envList(workflow, queueShards.pullRequestList) ?? [],
        envList(workflow, queueShards.queueList) ?? [],
      ),
    }),
  };
}
