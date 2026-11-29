# paperclip.branch-update-write-scope

- Status: active
- Since: unreleased
- Source: HAL-18031; the branch credential of the merge-control ADR (HAL-17700); Julian's OK with changes on HAL-18035; merge control's proactive rebase (HAL-17708)

When the PR watcher or merge control rebases a branch, the plugin shall send only GitHub's `updatePullRequestBranch` mutation with `updateMethod: REBASE` written into the document and only the variables `pullRequestId` and `expectedHeadOid`, as a POST to `https://api.github.com/graphql`, only for an open pull request of the repository it may write to whose head branch is in that repository, still at the head it read, and neither `main` nor protected nor under a ruleset, all read with the read token; it shall refuse anything else before it is sent, resolve the branch token at each rebase and keep it out of its state, logs and what it returns, and build the client only in the stack rebase job and in merge control's rebase (`merge-control-rebase.ts`), there only in act mode with `mergeControl.rebase` on. Widening it to `MERGE` or adding any other mutation needs Julian's OK again.

## Examples

- Given an open pull request on an agent's branch at the head the watcher read,
  when the client rebases it,
  then it sends the one mutation with that pull request's node id and head, and asks for the token once.
- Given another address, method, document, or variable,
  when it is checked,
  then it is refused.
- Given a fork's branch, a moved head, `main`, a protected or ruled branch, a closed pull request, another repository or a failed read,
  when the client is asked to rebase it,
  then it sends nothing and doesn't ask for the token.
- Given GitHub's error body or a network error that repeats the token,
  when the client returns the refusal,
  then the token is replaced by `[token]`.
- Given the package's source files,
  when they are read,
  then only the stack rebase job and merge control's rebase import the branch write client.
- Given merge control in shadow mode, with `mergeControl.rebase` off, or without the branch credential,
  when a pass runs,
  then no branch client is built and nothing is sent for an `update-branch`.
