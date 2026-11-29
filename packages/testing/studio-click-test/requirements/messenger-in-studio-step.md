# studio-click-test.messenger-in-studio-step

- Status: active
- Since: unreleased
- Source: HAL-21060: a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716); Messenger's page in the Studio window with one list column (HAL-21389, HAL-21050)

When the Messenger in Studio step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, and click Messenger on the icon rail (`messenger.rail-entry`), since Messenger isn't in the Places list. It shall wait up to 30 seconds for Messenger's content pane in the active tab's page, then require that the window's list column holds Messenger's list (`shell.rail-entry-page`) and that the page draws no list of chats of its own, outside hidden tabs' pages, so the window shows one list column (`messenger.framed-list`). It shall pass with or without a connection: with nothing connected the column holds no chats and the pane says so. Messenger's list takes the places' room in the list column, so once Messenger opened the step shall click Library on the rail again, whatever it read, and it shall give the window its size back whatever it found. It shall fail as `NO_MESSENGER_IN_RAIL` when the rail has no Messenger, with the screen's last words in its note, as `NO_MESSENGER_PAGE` when no content pane shows, as `NO_WINDOW_LIST_COLUMN` when the window's list column isn't Messenger's, and as `NOT_ONE_LIST_COLUMN` when the page draws its own list of chats.

## Examples

- Given the demo with Messenger on the rail,
  then the step passes, having clicked Messenger and then Library, and the window is 800 × 600 again.
- Given a rail with no Messenger,
  then the step fails as `NO_MESSENGER_IN_RAIL`.
- Given a rail whose Messenger opens no page,
  then the step fails as `NO_MESSENGER_PAGE`.
- Given a window whose list column keeps the places beside Messenger's page,
  then the step fails as `NO_WINDOW_LIST_COLUMN`.
- Given a page that draws its own list of chats beside the window's list column,
  then the step fails as `NOT_ONE_LIST_COLUMN`, and Library is clicked all the same.
