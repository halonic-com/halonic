# studio-click-test.file-review-steps

- Status: active
- Since: unreleased
- Source: HAL-21350 (follow-up of HAL-21075): a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716)

When the steps of `studio-click-test.kit-steps` have run, the click test shall check the file tab's review bar on the installed app, in a wide window with the sidebar on its Files view. It shall first seed a change to review: a script in the page finds the open demo as the first of `Acme demo`, `Acme demo 2`, … in Documents that the shell lets it read, and writes, through the shell's own file commands, a review record for `hubs/support/agents/writer.agent.yaml` in the form the app writes one, with the file as it is now as last seen and a baseline with one more line, so the file has one change to review. It shall then search the Files view for "writer", open the file's row, and pass when the file's review bar shows **Accept file** and, once clicked, has gone (`files.ui.file-review`, `studio.workspace-file-review`). It shall give the sidebar back to the places. It shall fail with the first failing part's code: `NOT_SEEDED` with the script's answer, `NO_FILE_ROW`, `NO_REVIEW_BAR` and `NOT_ACCEPTED`. When it fails or throws after seeding, it shall remove the record again, so the steps after it find nothing to review.

## Examples

- Given the demo with Writer's file,
  when the step runs,
  then it seeds the record, opens the file from Files, clicks Accept file and passes once the bar has gone.
- Given a page script that finds no open demo,
  then the step fails as `NOT_SEEDED`, its note holding the script's answer, having opened no file.
- Given a file tab without Accept file,
  then the step fails as `NO_REVIEW_BAR` and removes the record again.
- Given a driver call that throws after seeding,
  then the step removes the record again.
- Given a word copied from a file that no longer holds it, or an Acme example without `hubs/support/agents/writer.agent.yaml`,
  then the package's own tests fail.
