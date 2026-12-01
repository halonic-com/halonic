# source-control.change-list-new-tab-key

- Status: active
- Since: unreleased
- Source: HAL-22641, from the words and accessibility check on HAL-22638 (WCAG 2.2 SC 2.1.1 Keyboard); `source-control.change-list-new-tab`

When the person presses Ctrl Enter (Cmd Enter on a Mac) on the focused row of a changed item that has a page of its own (an agent, a workflow or a routine), the Changes list shall open that item in a new tab, as a Ctrl-click on the row does (`source-control.change-list-new-tab`), and shall leave the content pane and what it shows as they are. A plain Enter shall still open the item's What changed (`source-control.change-list`). On the row of an item with no page of its own, such as a file under "Other files", and on a version's row in History, Ctrl Enter or Cmd Enter shall open nothing.

## Examples

- Given the agent Triage changed,
  when the person moves the focus to the row "Triage" and presses Ctrl Enter or Cmd Enter,
  then the agent Triage opens in a new tab each time, and What changed doesn't open.
- Given the same list,
  when the person presses Enter on the row "Triage" with no key held,
  then Triage's What changed opens and no tab does.
- Given `README.md` changed, under "Other files",
  when the person presses Ctrl Enter on its row,
  then nothing opens.
- Given History lists the version "Sorter replies in Dutch",
  when the person presses Ctrl Enter or Cmd Enter on its row,
  then the content pane doesn't show the version, and a plain Enter still does.
