# Decision: the Inbox's list moves into the window's list column

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21061 (the follow-up of HAL-21050, whose plan Liam OK'd on HAL-21051)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:UeORkKRItng0eh+ZS3UxrZiL6USJVrc8fuMbWt48MSWsiOqbpbKyTw83jApQJiwBZdO1r8s0UIbpG+yXnrRNDQ==

`inbox.list-column` gets new lines and changed examples. From 900px Studio's window draws the Inbox's
list in its own list column (`shell.rail-frame`), as it does for Changes since HAL-21050, so the
Inbox no longer shows two list columns beside the rail. The page is then the open item alone, under
a screen-reader `h1`; the list's title is an `h2`. The 34 % column of the page stays where the Inbox
draws both panes itself, as in its own window, so the first example now names Studio's window and
the window's list column.

`studio-click-test.inbox-list-column` changes with it: the step reads the list pane in the window's
list column, at most 380px wide, and fails as `TWO_LIST_COLUMNS` when the page draws one too. Its
tests of a list at 34 % of the page are replaced by tests of the list in the window's list column;
the other codes keep their tests. In the Inbox's tests, the one that draws `InboxPage` gives it the
page's new props (`open`, `setOpen`, `listInFrame`).

`inbox.page` is reworded to agree: "Inbox" and Needs you show in the page or, where the window draws
the list in its list column, there. Its "Nothing shall be open when the page opens" now says it
holds where the window keeps what's open for the tab too, with an example and tests: the page
empties the tab's slot as it leaves, so no view draws the item of the last visit when you come back,
and an item another page asked for meanwhile still opens, in React's StrictMode too. Two more tests
show what that protects: an item that became new again while you were away keeps its dot
(`inbox.read-marks`), and a note set aside for the open approval stays until its card opens again
(`inbox.secret-hold`). No test of those three requirements was changed or removed.

Three of the app's tests reached the Inbox through its row in Places, which a wide window no longer
shows while the Inbox is open, as its own list has that column. They now follow the new layout and
check as much as before: `studio.served-inbox` reads the agent's name in the window's list column
after the rail's Inbox opens the place, `studio.served-wait-context` picks the desktop's row there
(the phone's stays in the page), and `studio.entry` also checks that the page of a place with its
own list, opened by its rail entry, draws without stopping. No other test was weakened or removed.

## Covers

- inbox.list-column
- inbox.page
- studio-click-test.inbox-list-column
- studio.served-inbox
- studio.served-wait-context
- studio.entry
