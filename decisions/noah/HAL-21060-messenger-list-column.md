# Decision: Messenger opens in the Studio window, with its chats in the window's one list column

- Approval: /HAL/issues/HAL-21060 (the plan is approved on HAL-21051 and HAL-21389; it waits on the board's pick 5)
- Kind: user-visible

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

Nothing is weakened: every earlier example and test stays as it was, and the Messenger's own
window is unchanged.

## Covers

- messenger.rail-entry
- messenger.framed-list
- studio.desktop-rail-selection
- studio-click-test.affected-steps
