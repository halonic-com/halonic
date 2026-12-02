# paperclip.required-settings

- Status: active
- Since: unreleased
- Source: HAL-18132 item 4 (Chief on HAL-17912, 25 Nov 09:07 and 09:19 UTC): the seats plugin's settings were never entered and its jobs answered with empty data, and merge control's shadow recorded `observed: []` while `mergerLogin` was empty (HAL-18324)

The merge control pass, in `shadow` and `act` mode, shall require `repos`, `mergerLogin` and `githubToken`, and in `act` mode `mergeQueueToken` too. The PR watcher shall require `repos` and `githubToken`.

The plugin shall count a setting as empty when it is unset or blank, when a secret setting isn't bound to the plugin or can't be read, when `mergerLogin` isn't a GitHub login, and when `repos` is saved with no usable repository. An unset `repos` takes the manifest's default and isn't empty.

If a required setting is empty, then the job shall run no pass for the company: it shall make no GitHub call, decide nothing and save no pass state, and its summary (the PR watcher's log line) shall read `not configured: <settings>`, naming every empty one.

If a required setting is empty, then the job shall post one warning on the reader alert task naming the job and the setting. It shall post again only after the setting has been filled and then emptied again. A post that fails is posted at the next pass. In a dry run, or with no reader alert task set, it shall log the warning instead.

The job shall log a refused pass once per worker start and set of empty settings.

If merge control reads the facts with an empty `mergerLogin`, then the read shall fail instead of giving no observed actions.

The plugin shall name settings only: no setting's value shall appear in a summary, log line, warning or state.

## Examples

- Given merge control in `shadow` mode with `repos` saved as `[]` and no `mergerLogin`,
  when a pass runs,
  then its summary reads `not configured: repos, mergerLogin` and it reads no facts.
- Given merge control in `shadow` mode with no `mergerLogin`,
  when two passes run,
  then one warning naming `mergerLogin` is posted, and no pass state is saved.
- Given a warning posted for `mergerLogin`,
  when the board sets it, a pass runs, and the board empties it again,
  then a second warning is posted.
- Given a `githubToken` the host can't resolve,
  when the PR watcher's pass runs,
  then it logs `not configured: githubToken` and no log line or warning holds the host's error.
