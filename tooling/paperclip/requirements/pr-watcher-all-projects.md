# paperclip.pr-watcher-all-projects

- Status: active
- Since: unreleased
- Source: HAL-18281, from Chief on HAL-17912 (live changes of 24–25 Nov, item 5, and the workspace-company access fix of 25 Nov): 11 projects had no watcher, which missed #5559

When a `pr-watch` pass runs, the plugin shall read the GitHub repositories of every project's workspaces in Paperclip and watch them after the repositories its `repos` setting names, so a pull request on a branch `<agent>/HAL-<n>-<words>` in any project's repository is found for its task. Only a project repository whose owner is one of the owners in `repos` (not case-sensitive) shall be watched: any other is logged and never read, because anyone can point a project at any repository and the watcher trusts a watched repository's merges and checks. A repository after the first that the token doesn't reach (GitHub answers it can't resolve the repository, or that a resource isn't accessible) shall be reported once, as a comment on the task in the `readerAlertTask` setting saying the board adds it to the reader App's installation, tried again only every 6 hours, reported again only after a pass read it, and listed in the snapshot's `unreadRepos`, so its pull requests count as unknown, never as none. The plugin shall never create a repository or change a ruleset, and only log the alert while `mergeWatchersDryRun` is on or `readerAlertTask` is not set.

## Examples

- Given `repos` set to `acme/tools` and a project whose workspace is `https://github.com/acme/website`,
  when a pass runs,
  then it reads `acme/website`, and its merged pull request on `mateo/HAL-77-x` is found for HAL-77.
- Given `repos` set to `acme/tools` and a project whose workspace is `https://github.com/other/website`,
  when a pass runs,
  then GitHub isn't asked about `other/website`, it isn't in the snapshot, and no reader alert is posted for it.
- Given a project repository the token gets a 404 for,
  when two passes run 10 minutes apart,
  then one alert is posted, GitHub is asked about that repository once, and both snapshots list it as unread.
