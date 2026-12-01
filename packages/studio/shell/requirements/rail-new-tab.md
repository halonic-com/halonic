# shell.rail-new-tab

- Status: active
- Since: unreleased
- Source: HAL-21419, from the flow check on HAL-21406 (item 6); HAL-20673 rail flows, line 33; `shell.sidebar-places` (a place's new tab); `kit.rail-button-new-tab`

When the person Ctrl-clicks, Cmd-clicks or middle-clicks a rail entry that has a page, the icon rail shall open that page in a new tab next to the active one, as a sidebar place does (`shell.sidebar-places`): the active tab shall stay active, the rail's selected entry and the focus shall stay where they are, and the announcer shall say "Opened <entry> in a new tab.", or "<entry> is already open in a tab." when a tab already shows that page, opening no second one. A plain click shall still open the entry's page in the active tab (`shell.rail`). On an entry with no page yet, a Ctrl-click or a Cmd-click shall do what a plain click does and a middle click shall do nothing. On Settings, a Ctrl-click or a Cmd-click shall open the Settings dialog as a plain click does, and a middle click shall do nothing.

## Examples

- Given the active tab shows Home,
  when the person Ctrl-clicks, Cmd-clicks or middle-clicks Inbox,
  then a second tab shows the Inbox, the active tab still shows Home with Home selected, and the announcer says "Opened Inbox in a new tab."
- Given a tab already shows the Inbox,
  when the person middle-clicks Inbox,
  then no tab is added and the announcer says "Inbox is already open in a tab."
- Given the active tab shows Home,
  when the person clicks Runs with no key held,
  then the active tab shows Runs, with the focus on its heading, and no tab is added.
- Given an entry that opens no page yet,
  when the person Ctrl-clicks, Cmd-clicks or middle-clicks it,
  then no tab is added.
- Given the rail's Settings,
  when the person Ctrl-clicks it,
  then the Settings dialog opens; and when the person middle-clicks it, nothing opens.
