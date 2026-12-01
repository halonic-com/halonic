# shell.rail-new-tab-key

- Status: active
- Since: unreleased
- Source: HAL-22641, from the words and accessibility check on HAL-22638 (WCAG 2.2 SC 2.1.1 Keyboard); `shell.rail-new-tab`; `kit.rail-button-new-tab-key`

When the person presses Ctrl Enter (Cmd Enter on a Mac) on a focused rail entry that has a page, the icon rail shall open that page in a new tab next to the active one, as a Ctrl-click on the entry does (`shell.rail-new-tab`): the active tab shall stay active, the rail's selected entry shall stay, the focus shall stay on the entry, and the announcer shall say "Opened <entry> in a new tab.", or "<entry> is already open in a tab." when a tab already shows that page, opening no second one. A plain Enter shall still open the entry's page in the active tab (`shell.rail`). On an entry with no page yet, and on Settings, Ctrl Enter or Cmd Enter shall do what a plain Enter does.

## Examples

- Given the active tab shows Home,
  when the person moves the focus to Inbox and presses Ctrl Enter or Cmd Enter,
  then a second tab shows the Inbox, the active tab still shows Home with Home selected, the focus is still on Inbox, and the announcer says "Opened Inbox in a new tab."
- Given a tab already shows the Inbox,
  when the person presses Ctrl Enter on Inbox,
  then no tab is added and the announcer says "Inbox is already open in a tab."
- Given the active tab shows Home,
  when the person presses Enter on Runs with no key held,
  then the active tab shows Runs, with the focus on its heading, and no tab is added.
- Given an entry that opens no page yet,
  when the person presses Ctrl Enter on it,
  then no tab is added.
- Given the rail's Settings,
  when the person presses Ctrl Enter on it,
  then the Settings dialog opens and no tab is added.
