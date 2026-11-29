# Decision: Messenger opens in the Studio window, with its chats in the window's one list column

- Approval: /HAL/issues/HAL-21060 (the plan is approved on HAL-21051 and HAL-21389; it waits on the board's pick 5)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:2k3rAQm0HBViVVYCfjU/+6x3GsTtAVG0jXQbMWuicHdF27TlqVmw3mRyH+RyHkS6k+VPSpxiOFId4TkOxe94DQ==

Messenger's rail entry opened no page: Messenger had only its own window. The shell can now draw
a rail entry's page with its list column (`shell.rail-entry-page`, HAL-21389), so the entry opens
Messenger's page in the Studio window, on the desktop and on a phone, where its tab then shows.

`messenger.rail-entry` said the entry opens no page, or Messenger's page on the phone. It now says
the entry opens that page and brings it through `page`. This is the stricter half of the old
clause: the test no longer accepts an entry that opens nothing.

`messenger.framed-list` said the Messenger draws its own framed panel with its list column beside
the chat. Inside the Studio window that would be a second list column and a second frame. The
clause now says: in its own window the Messenger is as before; in the Studio window the page fills
the window's panel, and from 900px the chats are in the window's list column and the page is the
content pane alone. With nothing connected the window's column holds no list. Five examples are
added and none is removed.

`studio.desktop-rail-selection` said the desktop's rail opens only pages added as a place or as an
item kind. Messenger is neither, by design: it is no sidebar place (HAL-21389), so its entry
brings its page. The clause now names that third way, and its test still fails for an entry that
opens a key nobody draws. One example and one test are added.

The click test's `studio-click-test.affected-steps` test lists the steps a change to Messenger
runs; the new step, `messenger-in-studio`, is added to that list.

The list in the window's column also shows beside Overview and Spend and seats, the places
Messenger's entry holds (`shell.list-column-sections`), where no Messenger page is drawn. One
sentence and one example of `messenger.framed-list` say the list reads the chats itself then.

Three shell examples took "Messenger has no page yet" as their premise: one each in `shell.rail`,
`shell.rail-frame` and `shell.phone-bars`. The shell still behaves so for an entry without a page,
and their tests, which use made-up entries, are unchanged; but the app no longer has that case, so
the examples now speak of a feature's entry that opens no page, without calling it today's
Messenger.

Nothing is weakened: every earlier example and test keeps its outcome, and the Messenger's own
window is unchanged. The app's walk through every place (`studio.entry`) opens Overview and Spend
and seats as before, through their rows below Messenger's list.

## Covers

- messenger.rail-entry
- messenger.framed-list
- studio.desktop-rail-selection
- studio-click-test.affected-steps
- shell.rail
- shell.rail-frame
- shell.phone-bars
