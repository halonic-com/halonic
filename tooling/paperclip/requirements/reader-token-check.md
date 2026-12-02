# paperclip.reader-token-check

- Status: active
- Since: unreleased
- Source: HAL-18132 item 8 (checking the reader token after a key rotation); the host mints the read-only App's token every 10 minutes with a 1 hour lifetime, and the plugin never mints and never reads the App key

The PR watcher shall ask GitHub what its `githubToken` reaches (`GET /installation/repositories`, read-only) at a worker's first pass and then at most once an hour, before it reads anything else with the token. After a finding that keeps it from using the token, it shall ask again at the first pass that reads a different token, and at each pass after it until GitHub answers for that token.

If the setting, trimmed, holds anything but visible ASCII (such as two tokens joined by a line break), then the PR watcher shall send no request with it, shall post one alert "reader token malformed" and shall run no pass with it.

Only the PR watcher is gated by this check: merge control reads with the same setting on its own, and gating it is follow-up HAL-22817.

If a repository of the configured projects (the settings' repositories and every project's under the same owners) isn't in the token's list, then the PR watcher shall post one alert on the reader alert task naming that repository.

If the token has a write permission on any repository (`admin`, `maintain`, `push` or `triage` in the repository's `permissions` field; GitHub lists `contents: write` as `push`), then the PR watcher shall post one alert naming the permission and shall run no pass with that token.

If GitHub lists a repository without a `permissions` field, then the PR watcher shall post one alert that the write check didn't run, and shall keep using the token: the write check relies on that field.

If GitHub refuses the token (401) and the setting, read again, gives the same token or another one GitHub also refuses, then the PR watcher shall post one alert "reader token invalid: mint failed or old key deleted before the new token was minted" and shall run no pass with it.

If the setting has held the same token for more than 70 minutes, then the PR watcher shall post one alert "reader token not rotated", naming the time it has held it since at least (a worker's first pass, after a restart).

The PR watcher shall alert once per finding: a finding that clears and comes back alerts again, and a post that fails is posted at the next pass, without the ones posted before it. In a dry run, or with no reader alert task set, it shall log the alert instead.

If GitHub gives no answer to go by (a network failure, a timeout or another status), or the projects' repositories can't be listed, then the PR watcher shall post no alert, shall keep the last answer's findings, and shall ask again at the next pass.

The PR watcher shall put no token value into any alert, log line or state: a failure is named by its status, its error's name or its cause's code, never by a message, and a rotation is seen by comparing SHA-256 digests kept only in the worker's memory.

## Examples

- Given a token whose list has `halonic-com/halonic` and `halonic-com/cloud` and a project on `halonic-com/website`,
  when two checks an hour apart run,
  then one alert names `halonic-com/website`.
- Given a token with `push` on `halonic-com/halonic`,
  when the watcher's pass runs,
  then it posts one alert naming `push`, and sends no GitHub request beyond the check.
- Given a token GitHub answers with 401, and a setting that gives the same token when read again,
  when two checks an hour apart run,
  then one "reader token invalid" alert is posted.
- Given a token GitHub answers with 401, and a setting that gives a new, valid token when read again,
  when the check runs,
  then the pass uses the new token and posts no alert.
- Given a setting that has held the same token since 06:00 CET,
  when a pass runs at 07:11 CET,
  then one "reader token not rotated" alert is posted, and none after a new token is set.
- Given a token GitHub answers with 401 at 06:00 CET,
  when a new, valid token is set and a pass runs at 06:10 CET,
  then the pass checks and uses the new token.
- Given a setting holding two tokens joined by a line break,
  when the watcher's pass runs,
  then it sends no request, posts one "reader token malformed" alert, and no log line holds either token.
