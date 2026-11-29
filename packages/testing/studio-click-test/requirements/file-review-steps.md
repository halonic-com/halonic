# studio-click-test.file-review-steps

- Status: active
- Since: unreleased
- Source: HAL-21350 (follow-up of HAL-21075): a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716)

After every other step, the click test shall check the assistant's changes to review on the installed app in two steps, each in a wide window and each seeding its own change first. To seed one, it shall run a script in the page that finds the open demo as the first of `Acme demo`, `Acme demo 2`, … in Documents that the shell lets it read, and writes, through the shell's own file commands, a review record for `hubs/support/agents/writer.agent.yaml` in the form the app writes one, with the file as it is now as last seen and a baseline with one more line, so the file has one change to review. **The file tab's review bar** shall switch the sidebar to Files, search for "writer", open the file's row, and pass when the file's review bar shows **Accept file** and, once clicked, has gone (`files.ui.file-review`, `studio.workspace-file-review`); it gives the sidebar back to the places. **Code's Changed chip** shall click Code on the rail, require the **Changed** chip with "1 file to review", pick it, search for "writer", open the file's row in Code's list column, and pass when the pane's review bar shows **Accept file** and, once clicked, has gone (`files.code-list-changed-chip`, `studio.workspace-file-review`). A step shall fail with the first failing part's code: `NOT_SEEDED` with the script's answer, `NO_CODE_IN_RAIL`, `NO_CHANGED_CHIP`, `NO_FILE_ROW`, `NO_REVIEW_BAR` and `NOT_ACCEPTED`, and a step that fails after seeding shall remove the record again, so the steps after it find nothing to review.

## Examples

- Given the demo with Writer's file,
  when the review bar's step runs,
  then it seeds the record, opens the file from Files, clicks Accept file and passes once the bar has gone.
- Given a page script that finds no open demo,
  then the step fails as `NOT_SEEDED`, its note holding the script's answer, having opened no file.
- Given a rail without Code, as for a folder the app finds no code in,
  then Code's Changed chip step fails as `NO_CODE_IN_RAIL` and removes the record again.
- Given a word copied from a file that no longer holds it, or an Acme example without `hubs/support/agents/writer.agent.yaml`,
  then the package's own tests fail.
