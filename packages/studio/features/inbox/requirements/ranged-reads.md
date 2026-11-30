# inbox.ranged-reads

- Status: active
- Since: unreleased
- Source: HAL-21562, step 3a of the plan on HAL-21548; ranged reads added by the board on HAL-10 (29 Nov 2026)

The Inbox shall offer its items to a renderer other than the desktop's screens as plain data, through the
`InboxReaderService`: one range of a view at a time, read by position or from a cursor (older or newer than an
item), never the whole list. When the items change, the Inbox shall send only the change, by item id, and not the
whole list. When a renderer approves or rejects an item by its id, the Inbox shall send that answer to the item's
run as the screens do; when the item no longer waits for an answer, it shall refuse with `InboxItemGoneError`.
The Inbox's logic shall boot and run with no React or React DOM loaded.

## Examples

- Given three tool calls waiting for your OK,
  when a renderer reads 2 items from the start of the approvals view,
  then it gets the two newest, the total of 3 and a cursor for the older one.
- Given that range,
  when the renderer approves the first item and rejects the second,
  then each run gets its answer, and each change arrives as the id of the item that left.
