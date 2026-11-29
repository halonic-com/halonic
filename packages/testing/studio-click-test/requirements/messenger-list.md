# studio-click-test.messenger-list

- Status: active
- Since: unreleased
- Source: HAL-20955, the click steps for `messenger.framed-list` (#6909) and `messenger.pinned-chats` (#6929); Nora's review of #7014

When the click test runs either Messenger list step, it shall first put the main window on a workspace and bring the Halonic Messenger's window back with the seeded chat listed, failing the step as `NO_CHAT` with the window's last text when it doesn't show, and shall run the step in a 1280 × 800 window with the wide-window step's guards, giving the window its size back after. When the click test runs the list-column step, it shall read the width the app drew for the list column and for the page that holds it, and shall fail the step as `LIST_COLUMN_WIDTH`, naming both widths, unless the list column is 34% of the page, at least 208px and at most 380px, within 1px; it shall then read the list column's end line and the page's line, and shall fail the step as `LIST_COLUMN_LINE`, naming both, unless the end line is 1px wide in the page's line colour. Where the Messenger shows no list column, the click test shall fail the list-column step as `NO_LIST_COLUMN`. When the click test runs the pins step, it shall open the seeded chat, failing the step as `NO_CHAT` when its row can't be clicked, pick Pin chat in its ··· menu, and read the chat's row in a group headed "Pinned" that comes before the Chats list; it shall then pick Unpin chat whatever it read, so the pin doesn't outlive the step, and shall fail the step as `NOT_PINNED_FIRST` when the row wasn't there, and as `PINNED_STAYED` when the "Pinned" group still shows after Unpin chat. If Pin chat or Unpin chat can't be picked, then the click test shall fail the pins step as `NO_PIN_CHAT` or `NO_UNPIN_CHAT`.

## Examples

- Given a list column 380px wide on a 1200px page with a 1px end line in the page's line colour,
  then the list-column step passes in a 1280 × 800 window and gives the window its size back.
- Given a list column 300px wide on a 1200px page,
  then the list-column step fails as `LIST_COLUMN_WIDTH`, naming 300px and 1200px.
- Given a list column with no end line,
  then the list-column step fails as `LIST_COLUMN_LINE`.
- Given a list column with a 1px end line in `rgb(0, 0, 0)` on a page whose line is `rgb(228, 228, 231)`,
  then the list-column step fails as `LIST_COLUMN_LINE`, naming both colours.
- Given a Messenger with no list column,
  then the list-column step fails as `NO_LIST_COLUMN`.
- Given a Messenger whose window never lists the seeded chat,
  then each step fails as `NO_CHAT`.
- Given Pin chat that puts the row under "Pinned" above the Chats list, and Unpin chat that takes the group away,
  then the pins step passes, having picked Pin chat and then Unpin chat.
- Given Pin chat that pins the chat but draws no "Pinned" group above the Chats list,
  then the pins step fails as `NOT_PINNED_FIRST`, and still picks Unpin chat.
- Given Unpin chat that leaves the "Pinned" group,
  then the pins step fails as `PINNED_STAYED`.
- Given a seeded chat whose row can't be clicked,
  then the pins step fails as `NO_CHAT`.
- Given a ··· menu with no Pin chat,
  then the pins step fails as `NO_PIN_CHAT`.
- Given a ··· menu with no Unpin chat after the pin,
  then the pins step fails as `NO_UNPIN_CHAT`.
