import type { EarlyChecks, FastPathOptions, JobKeys, QueueShards } from "./options.ts";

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

/** The snippet for each pattern the repo turned on and that has one in this version. */
export function snippetsFor(
  options: FastPathOptions,
  lists: { readonly pullRequest: readonly string[]; readonly queue: readonly string[] },
): Partial<Record<"earlyChecks" | "queueShards", string>> {
  return {
    ...(options.earlyChecks && {
      earlyChecks: earlyChecksSnippet(options.jobs, options.earlyChecks),
    }),
    ...(options.queueShards && {
      queueShards: queueShardsSnippet(options.queueShards, lists.pullRequest, lists.queue),
    }),
  };
}
