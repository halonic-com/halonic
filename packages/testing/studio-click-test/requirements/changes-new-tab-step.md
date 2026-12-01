# studio-click-test.changes-new-tab-step

- Status: active
- Since: unreleased
- Source: HAL-22658, asked for in the review of HAL-22641's pull request: the click step for a Changes row opened in a new tab, by Ctrl-click (`source-control.change-list-new-tab`) and by Ctrl Enter (`source-control.change-list-new-tab-key`); `studio-click-test.changes-plain-lists`, `studio-click-test.rail-new-tab-step`, `studio-click-test.rail-new-tab-key-step`

When the Changes new-tab step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, open Changes from Places and wait for a changed row as the plain lists step does (`studio-click-test.changes-plain-lists`), turning history on when the page offers it. It shall then make two presses, one after the other, on the row of the demo's agent Writer in the list of changes in the window's list column: a Ctrl-click on the row after a page script scrolled the row into view (`scrollIntoView`, block `nearest`, at once) and answered that it is, as the driver's Ctrl-click doesn't scroll to its target, and Ctrl and Enter together after a page script moved the focus to the row and answered that the focus is on it. Before each press it shall wait up to 10 seconds for the row, and read how many tabs the Open tabs strip has, the active tab's id (`data-tab-id`), and whether the row is the current one, as it is while the content pane shows Writer's What changed. After each press it shall wait up to 10 seconds for one more tab. A press shall pass when the strip has one more tab, the active tab still has the id it had, the tab right after the active one is named "Writer", alone or before ", " and its kind, and the row is not the current one unless it was before the press. Whatever a press left, when the strip has more tabs than before and one of them is on Writer, the step shall click that tab, press Ctrl W and wait up to 10 seconds for the strip to have the tabs it had; when the active tab then isn't the one that was active before the press, as closing the active tab activates the tab that takes its place, which is Changes' tab only while it is the strip's last, it shall click the tab that was active before the press. A press that failed shall keep its own code whatever the close leaves. The step shall pass when both presses pass, each new tab was closed again and the tab that was active is the active one again; after a failing press it shall make no further press. It shall give the window its size back. It shall run right after the plain lists step, which leaves the demo's history on with no version, so Writer is a change. It shall fail as `NO_CHANGES` when Changes doesn't open, with the plain lists step's codes when no changed row shows, as `NO_ITEM_ROW` when the list has no row for Writer, as `ITEM_TAB_OPEN` when a tab is already on Writer before a press, as `NO_TABS` when the strip shows no active tab, as `ROW_NOT_IN_VIEW` when the row couldn't be scrolled into view, with the script's answer and no click made, as `CTRL_CLICK_REFUSED` when the driver couldn't Ctrl-click the row, with the driver's reason, as `ROW_NOT_FOCUSED` when the focus couldn't be moved to the row, with the script's answer and no key pressed, as `KEYS_REFUSED` when the driver couldn't press the keys, with the driver's reason, as `OPENED_IN_PLACE` when no tab was added and the row became the current one, as a plain click or Enter leaves it, as `TAB_NOT_OPENED` when no tab was added otherwise, with the counts, as `ACTIVE_TAB_CHANGED` when another tab is the active one, as `ITEM_TAB_NOT_NEXT` when the tab right after the active one isn't on Writer, as `WHAT_CHANGED_OPENED` when a tab was added and the row also became the current one, as `TAB_NOT_CLOSED` when a passing press's tab is still open after Ctrl W, and as `ACTIVE_TAB_NOT_BACK` when, after a passing press's tab was closed, the tab that was active before the press couldn't be clicked or a click on it left another tab active. Each note from `NO_ITEM_ROW` on shall name the press it belongs to.

## Examples

- Given Changes lists Writer among the changes, one tab, on Changes, and the content pane on no item,
  when the step Ctrl-clicks Writer's row,
  then a second tab named "Writer, agent" sits right after the first, the first is still the active one, the row is not the current one, and the step closes the new tab;
  when it then moves the focus to the row and presses Ctrl Enter,
  then the same holds again, that tab is closed too, and the step passes.
- Given a Studio where a Ctrl-click on the row does nothing,
  then the step fails as `TAB_NOT_OPENED` with the counts, and presses no key.
- Given a Studio that treats a Ctrl-click on the row as a plain click,
  then Writer's What changed opens in the content pane, no tab is added, and the step fails as `OPENED_IN_PLACE`.
- Given a Studio where the Ctrl-click works and Ctrl Enter on the row does nothing,
  then the step closes the Ctrl-click's tab and fails as `TAB_NOT_OPENED`, naming Ctrl Enter.
- Given a Studio that treats Ctrl Enter on the row as a plain Enter,
  then the step fails as `OPENED_IN_PLACE`, naming Ctrl Enter.
- Given a Studio that makes the new tab the active one,
  then the step fails as `ACTIVE_TAB_CHANGED`, and the new tab is closed again.
- Given a Studio that opens the tab and also Writer's What changed,
  then the step fails as `WHAT_CHANGED_OPENED`, and the new tab is closed again.
- Given the content pane already on Writer's What changed before the presses,
  when both presses add a tab beside the active one,
  then the step passes, as the pane shows what it showed.
- Given a Studio that opens the tab on another item,
  then the step fails as `ITEM_TAB_NOT_NEXT` after the Ctrl-click alone, and clicks no tab to close.
- Given a Studio that makes the new tab the active one and whose Ctrl W closes nothing,
  then the step still fails as `ACTIVE_TAB_CHANGED`, not as `TAB_NOT_CLOSED`.
- Given another tab after Changes' tab, which becomes the active one when the new tab is closed,
  when both presses add a tab beside the active one,
  then the step clicks Changes' tab after each close and passes;
  and given a click that leaves the other tab active, the step fails as `ACTIVE_TAB_NOT_BACK`, naming the Ctrl-click.
- Given a page whose script finds no row to scroll into view,
  then the step fails as `ROW_NOT_IN_VIEW` and makes no click.
- Given a page where the focus can't be moved to Writer's row,
  then the step fails as `ROW_NOT_FOCUSED` and presses no key.
- Given the list of steps,
  then this step comes right after the plain lists step.
