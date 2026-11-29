# studio-click-test.code-changed-chip-step

- Status: active
- Since: unreleased
- Source: HAL-21371, split from HAL-21350 on the review of #7026: a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716)

When the steps of `studio-click-test.code-page-step` have run, and before those of `studio-click-test.file-review-steps`, the click test shall check Code's Changed chip on the installed app, in a wide window on the demo with no Settings over it. Since Code's page reads the files to review when it opens, and the step before leaves it open, it shall first click Library on the rail, then seed a change to review in `hubs/support/agents/writer.agent.yaml` as `studio-click-test.file-review-steps` does, and then click Code on the rail, so its page opens after the seed. It shall require in Code's list column the **Changed** chip with "1 file to review" (`files.code-list-changed-chip`), pick it, empty the column's "Search files" with Escape and type "writer", open the file's row, and pass when the content pane's review bar shows **Accept file** and, once clicked, has gone (`studio.workspace-file-review`). It shall fail with the first failing part's code: `NOT_SEEDED` with the script's answer, `NO_CODE_IN_RAIL`, `NO_CHANGED_CHIP`, `NO_FILE_ROW`, `NO_REVIEW_BAR` and `NOT_ACCEPTED`. When it fails or throws after seeding, it shall remove the record again, so the steps after it find nothing to review.

## Examples

- Given the demo with Code on the rail and Writer's file,
  when the step runs,
  then it clicks Library, seeds the record, clicks Code, picks Changed, opens the file, clicks Accept file in the pane and passes once the bar has gone.
- Given a rail without Code, as for a folder the app finds no code in,
  then the step fails as `NO_CODE_IN_RAIL` and removes the record again.
- Given Code's page still open from the step before, as when Library isn't on the rail,
  then the step fails as `NO_CHANGED_CHIP` and removes the record again.
- Given Changed showing no row for Writer's file,
  then the step fails as `NO_FILE_ROW` and removes the record again.
- Given a Changed chip that doesn't read "1 file to review",
  then the step fails as `NO_CHANGED_CHIP` without picking it, and removes the record again.
- Given a pane without Accept file,
  then the step fails as `NO_REVIEW_BAR` and removes the record again.
