# source-control.change-list-new-tab

- Status: active
- Since: unreleased
- Source: HAL-21419, from the flow check on HAL-21406 (item 6); HAL-20673 rail flows, line 35; `source-control.change-list` (a row's ⋮ Open); `shell.open-item`

When the person Ctrl-clicks, Cmd-clicks or middle-clicks the row of a changed item that has a page of its own (an agent, a workflow or a routine, as the row's ⋮ offers Open for), the Changes list shall open that item in a new tab, as the window opens an item in a new tab (`shell.open-item`), and shall leave the content pane and what it shows as they are. A plain click or Enter shall still open the item's What changed (`source-control.change-list`, `source-control.list-column`). On the row of an item with no page of its own, such as a file under "Other files", a Ctrl-click, a Cmd-click or a middle click shall open nothing.

A version's row in History is left out (the flow decision on HAL-22435): on the desktop it opens only in the content pane, and a Ctrl-click, a Cmd-click or a middle click does nothing on it.

## Examples

- Given the agent Triage changed,
  when the person Ctrl-clicks, Cmd-clicks or middle-clicks the row "Triage",
  then the agent Triage opens in a new tab each time, and What changed doesn't open.
- Given the same list,
  when the person clicks the row "Triage" with no key held,
  then Triage's What changed opens and no tab does.
- Given `README.md` changed, under "Other files",
  when the person Ctrl-clicks or middle-clicks its row,
  then nothing opens.
- Given History lists the version "Sorter replies in Dutch",
  when the person Ctrl-clicks, Cmd-clicks or middle-clicks its row,
  then the content pane doesn't show the version, and a plain click still does.
