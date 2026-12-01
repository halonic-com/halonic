# paperclip.merge-control-reviewer-scope

- Status: active
- Since: unreleased
- Source: HAL-18132 item 5; Chief on HAL-17912 (25 Nov), after HAL-18251: the plugin decides approvals with the reviewer scope compiled into its build, so a build older than `main`'s scope decides with old paths without anyone seeing it; Liam's decision on HAL-18282 (no runtime loader in the plugin)

The reviewer scope is `reviewer-paths.ts` and every file in its relative-import closure (today `reviewer-paths-manifest.ts`, `reviewer-paths-routine.ts` and `routing.ts`).

When a merge control pass has read GitHub's facts, the pass shall name in its summary the git blob shas of the reviewer scope's files that the plugin's build was made from, and shall decide approvals with that built scope only, never with a copy of any of them read from `main`.

While merge control runs, the plugin shall read the blob shas of the reviewer scope's files on `main` at most once an hour, with the read-only `githubToken`, asking GitHub for the blob ids only and never for the files' content.

If any blob sha on `main` differs from the build's, or a scope file is missing on `main`, then the plugin shall post one comment on the reader alert task (HAL-16007) saying "plugin reviewer scope behind main, redeploy", naming both sets of blob shas, and shall post again only when the blob shas on `main` change again.

## Examples

- Given a build whose `routing.ts` blob differs from `main`'s,
  when two passes an hour apart check `main` and see the same blobs,
  then exactly one alert is posted, and both passes decide the same as a pass without the check.
- Given that alert was posted,
  when `routing.ts` on `main` changes again,
  then one more alert is posted.
- Given a build whose `reviewer-paths-routine.ts` blob differs from `main`'s, and the other files match,
  when the hourly check runs,
  then one alert is posted.
- Given `routing.ts` was moved away on `main`,
  when the hourly check runs,
  then one alert is posted naming `routing.ts` as missing.
- Given `main` gets new commits that leave every scope file as it was,
  when the next hourly check runs,
  then no alert is posted.
