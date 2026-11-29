# paperclip.merge-control-rebase

- Status: active
- Since: unreleased
- Source: HAL-17708; "Proactive rebase after a merge" in the merge-control ADR (HAL-17700, board item 7)

While `mergeControl.rebase` is `true` and the branch credential (`branchUpdateToken`) is set, when a merge-control pass finds an open pull request on `main` from a branch in the repository, out of draft, not queued, approved or with a green `ci-ok`, that conflicts with `main`, the plugin shall ask GitHub once per head to rebase its branch (`update-branch`), at most `rebasesPerPass` per pass, verified fast-track ones first, then approved and green ones, then the rest, each by number; it shall send the rebase only in act mode and only through the branch write client (`paperclip.branch-update-write-scope`), and keep a rebased head's approval only when its patch-id is identical (`paperclip.merge-control-carry-over`). When GitHub or the client refuses a rebase, the plugin shall wake the author once for that head: the task the branch names to `todo`, with one comment that gives the reason and names the files the pull request and `main` both changed. A pull request only behind `main` is left to the queue (`paperclip.merge-control-behind-main`). While `mergeWatchersDryRun` is on, the wake only logs.

## Examples

- Given a conflicting fast-track pull request, a conflicting approved one, a conflicting green one without an approval, a draft and one only behind `main`,
  when a pass runs,
  then it rebases the fast-track one, then the approved one, then the green one, and neither the draft nor the one behind `main`.
- Given more conflicting pull requests than `rebasesPerPass`,
  when a pass runs,
  then it rebases that many and logs how many wait.
- Given a head already asked about,
  when the next pass runs,
  then it isn't asked again; a new head is.
- Given a rebased head whose approval names the old head,
  when the patch-ids are identical, then it is queued; when they differ, it isn't.
- Given a rebase GitHub refused with a merge conflict,
  when the pass ends,
  then the task its branch names goes to `todo` with one comment naming the files both sides changed, and is woken once.
- Given a rebase GitHub took, a dry run, or a branch that names no task,
  when the pass ends,
  then nobody is woken.
