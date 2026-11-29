# studio-click-test.rename-line-step

- Status: active
- Since: unreleased
- Source: HAL-20298, the review of #6726: a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`)

When the steps of `studio-click-test.try-it-steps` have run, the click test shall open Writer's page in the demo, press End in its name field and type a new name after Writer's, and pass when the element the field's `aria-describedby` names holds "Also updates 2 places: Support reply (Read the email), Support reply (Draft a reply)" (`shell.item-page-name-note`, `agents.page.rename-places`), with "Also updates" read from the Files words and the workflow and step names from the demo's Support reply. Whether the line shows or not, it shall then press Esc so nothing is renamed, and pass only when the field has no `aria-describedby` after it, whatever the page text still holds (the frame's live region keeps the words the field read out). A step that can't reach a control shall fail with its code: `NO_WRITER` or `NO_NAME_FIELD`; `NO_LINE` when the line doesn't show, and `LINE_STAYS` when it stays after Esc.

## Examples

- Given the demo's Writer, which Support reply runs in steps "Read the email" and "Draft a reply",
  then the step passes and leaves Writer's name as it was.
- Given a name field that shows no line,
  then the step fails as `NO_LINE`, and still presses Esc.
- Given a line that stays on the field after Esc,
  then the step fails as `LINE_STAYS`.
- Given a field whose line goes after Esc while the page text keeps its words,
  then the step passes.
- Given a Writer page that can't be opened,
  then the step fails as `NO_WRITER`.
