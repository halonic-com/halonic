# paperclip.merge-control-reviewer-scope

- Status: active
- Since: unreleased
- Source: HAL-18132 item 5; Chief on HAL-17912 (25 Nov), after HAL-18251: the plugin decides approvals with the reviewer scope compiled into its build, so a build older than `main`'s scope decides with old paths without anyone seeing it; Liam's decision on HAL-18282 (no runtime loader in the plugin)

The merge control pass shall name in its summary the git blob shas of `reviewer-paths.ts` and `routing.ts` that the plugin's build was made from, and shall decide approvals with that built scope only, never with a copy of either file read from `main`.

While merge control runs, the plugin shall read the blob shas of both files on `main` at most once an hour, with the read-only `githubToken`, asking GitHub for the blob ids only and never for the files' content.

If the blob shas on `main` differ from the build's, then the plugin shall post one comment on the reader alert task (HAL-16007) saying "plugin reviewer scope behind main, redeploy", naming both sets of blob shas, and shall post again only when the blob shas on `main` change again.

## Examples

- Given a build whose `routing.ts` blob differs from `main`'s,
  when two passes an hour apart check `main` and see the same blobs,
  then exactly one alert is posted, and both passes decide the same as a pass without the check.
- Given that alert was posted,
  when `routing.ts` on `main` changes again,
  then one more alert is posted.
- Given `main` gets new commits that leave both files as they were,
  when the next hourly check runs,
  then no alert is posted.
