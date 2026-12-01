# studio-click-test.rail-new-tab-step

- Status: active
- Since: unreleased
- Source: HAL-22416, asked for on HAL-21419: the click step for a Ctrl-click on a rail entry (`shell.rail-new-tab`, `kit.rail-button-new-tab`; HAL-20673 rail flows, line 33)

When the rail new-tab step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, and click Runs on the rail, so the active tab isn't on the Inbox: a tab already on the Inbox is only named again, with no second one opened. It shall wait up to 10 seconds until no tab in the Open tabs strip is named "Inbox", alone or before ", needs you", and then read how many tabs the strip has and the active tab's id (`data-tab-id`). It shall then Ctrl-click the Inbox's button on the icon rail (`studio-click-test.pointer-clicks`) and wait up to 10 seconds for one more tab. The step shall pass when the strip has one more tab, the active tab still has the id it had, and the tab right after the active one is named "Inbox". The click test's window has one tab when the step runs, so this check tells a tab opened after the active one from a tab opened before it or on another page; that the new tab opens right after the active one and not at the end of a longer strip is checked by the shell's own tests of `shell.rail-new-tab` (`packages/studio/shell/src/tabs/tab-set.test.ts`, with three tabs), not by this step. Whatever it found, when the strip has more tabs than before and one of them is on the Inbox, the step shall click that tab and press Ctrl W, so the window keeps the tabs it had; when none of them is on the Inbox, it shall click no tab. It shall give the window its size back. It shall read the names "Inbox" and "Runs" from `screenText`, each checked against its file, and shall run right after the More page step and right before the rail front step. It shall fail as `NO_RUNS_IN_RAIL` or `NO_INBOX_IN_RAIL` when the rail lacks that entry, as `INBOX_TAB_OPEN` when a tab stays on the Inbox after the click on Runs, as `NO_TABS` when the strip shows no active tab, as `CTRL_CLICK_REFUSED` when the driver couldn't make the click, with the driver's reason, as `OPENED_IN_ACTIVE_TAB` when no tab was added and the active tab is on the Inbox, as a plain click leaves it, as `TAB_NOT_OPENED` when no tab was added otherwise, with the counts, as `ACTIVE_TAB_CHANGED` when another tab is the active one, and as `INBOX_TAB_NOT_NEXT` when the tab right after the active one isn't on the Inbox.

## Examples

- Given one tab, on Runs,
  when the step Ctrl-clicks Inbox on the rail,
  then a second tab on the Inbox sits right after it, the first tab is still the active one, the step passes, and the Inbox tab is closed again.
- Given a Studio that treats the Ctrl-click as a plain click,
  then the active tab shows the Inbox, no tab is added, and the step fails as `OPENED_IN_ACTIVE_TAB`.
- Given a Studio that makes the new tab the active one,
  then the step fails as `ACTIVE_TAB_CHANGED`, and the new tab is closed again.
- Given a Studio that opens the Inbox tab before the active one,
  then the step fails as `INBOX_TAB_NOT_NEXT`, and the new tab is closed again.
- Given a Studio whose Ctrl-click opens a new tab on another page than the Inbox,
  then the step fails as `INBOX_TAB_NOT_NEXT` and clicks no tab to close it.
- Given a tab that stays on the Inbox after the click on Runs,
  then the step fails as `INBOX_TAB_OPEN` and Ctrl-clicks nothing.
- Given the list of steps,
  then this step comes right after the More page step and right before the rail front step.
