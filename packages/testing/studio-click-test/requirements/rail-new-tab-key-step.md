# studio-click-test.rail-new-tab-key-step

- Status: active
- Since: unreleased
- Source: HAL-22641, asked for in the review of its pull request: the click step for Ctrl Enter on a rail entry (`shell.rail-new-tab-key`, `kit.rail-button-new-tab-key`); `studio-click-test.rail-new-tab-step`

When the rail new-tab key step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, and click Runs on the rail, so the active tab isn't on the Inbox. It shall wait up to 10 seconds until no tab in the Open tabs strip is named "Inbox", alone or before ", needs you", and then read how many tabs the strip has and the active tab's id (`data-tab-id`). It shall then move the focus to the Inbox's button on the icon rail with a page script, which answers where the focus is, press Ctrl and Enter together, and wait up to 10 seconds for one more tab. The step shall pass when the strip has one more tab, the active tab still has the id it had, the tab right after the active one is named "Inbox", and the page script, run again without moving the focus, answers that the focus is still on the rail's Inbox. Whatever it found, when the strip has more tabs than before and one of them is on the Inbox, the step shall click that tab and press Ctrl W, so the window keeps the tabs it had. It shall give the window its size back. It shall run right before the agent sandbox step. It shall fail as `NO_RUNS_IN_RAIL` or `NO_INBOX_IN_RAIL` when the rail lacks that entry, as `INBOX_TAB_OPEN` when a tab stays on the Inbox after the click on Runs, as `NO_TABS` when the strip shows no active tab, as `INBOX_NOT_FOCUSED` when the focus couldn't be moved to the rail's Inbox, with the script's answer and no key pressed, as `KEYS_REFUSED` when the driver couldn't press the keys, with the driver's reason, as `OPENED_IN_ACTIVE_TAB` when no tab was added and the active tab is on the Inbox, as a plain Enter leaves it, as `TAB_NOT_OPENED` when no tab was added otherwise, with the counts, as `ACTIVE_TAB_CHANGED` when another tab is the active one, as `INBOX_TAB_NOT_NEXT` when the tab right after the active one isn't on the Inbox, and as `FOCUS_LEFT_INBOX` when the focus is elsewhere after the new tab opened, with the script's answer.

## Examples

- Given one tab, on Runs, and the focus moved to Inbox on the rail,
  when the step presses Ctrl Enter,
  then a second tab on the Inbox sits right after it, the first tab is still the active one, the focus is still on the rail's Inbox, the step passes, and the Inbox tab is closed again.
- Given a Studio that treats Ctrl Enter as a plain Enter,
  then the active tab shows the Inbox, no tab is added, and the step fails as `OPENED_IN_ACTIVE_TAB`.
- Given a Studio where Ctrl Enter on the rail's Inbox does nothing,
  then the step fails as `TAB_NOT_OPENED` with the counts.
- Given a Studio that makes the new tab the active one,
  then the step fails as `ACTIVE_TAB_CHANGED`, and the new tab is closed again.
- Given a Studio that moves the focus off the rail's Inbox when the new tab opens,
  then the step fails as `FOCUS_LEFT_INBOX`, and the new tab is closed again.
- Given a page where the focus can't be moved to the rail's Inbox,
  then the step fails as `INBOX_NOT_FOCUSED` and presses no key.
- Given the list of steps,
  then this step comes right before the agent sandbox step.
