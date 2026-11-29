# Decision: merge control may build the branch write client for its proactive rebase

- Task: HAL-17708
- Approval: the merge-control ADR (HAL-17700, board item 7) plans the proactive rebase with the branch credential; Julian reviews the new write path and Liam signs this note as the CTO
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:evEg4M31yDl53Y7IzytcOZj5tOg7u+qExVqYbEkWQ/upAyOo/7v8Qm87mplS14Hq0mFCwj2YgS44ZeV+QSp/AA==

## What changes

- `paperclip.branch-update-write-scope`: the branch write client may be built in a second place, `src/plugin/merge-control-rebase.ts`, and there only in act mode with `mergeControl.rebase` on and `branchUpdateToken` set. What the client may send doesn't change: the one `updatePullRequestBranch` mutation with `updateMethod: REBASE`, to `https://api.github.com/graphql`, after the same checks with the read token.
- Its import test now expects two importers, `plugin/merge-control-rebase.ts` and `plugin/stack-rebase-job.ts`, instead of one.
- New requirement `paperclip.merge-control-rebase` for the pick order, the once-per-head rule, the per-pass cap, the carry-over and the wake after a refused rebase.

## Why

The ADR's "Proactive rebase after a merge" uses the branch credential, kept apart from the queue credential so a leak of one can't do the other. Reusing the reviewed client keeps one allow-list and one set of tests instead of a copy in `merge-control/`.

`merge-control-behind-main` (HAL-17909) stays as it is: a pull request only behind `main` is not rebased, so the rebase picks only conflicting ones. "Would conflict in the queue" is left out: a rebase on `main` can't remove a conflict with a pull request that hasn't merged yet.

## Tests

No test was skipped or weakened. The import test still fails on any other importer. New tests: `merge-control/rebase.test.ts` (pick order, cap, once per head, behind-main untouched, carry-over only with an identical patch-id, `update-branch` only through the branch client) and `plugin/merge-control-rebase.test.ts` (one wake with the file list after a refusal, none otherwise, the client built only in act mode with the switch and the credential, and refusing another repository before the token is asked for).

## Covers

- tooling/paperclip/
- paperclip.branch-update-write-scope
- paperclip.merge-control-rebase
