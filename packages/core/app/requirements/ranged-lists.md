# app.ranged-lists

- Status: active
- Since: unreleased
- Source: HAL-21561 (board addition to HAL-21548, item 2: ranged reads)

The app boundary shall read a list by range: `count` items (at most 500) from a position of the view, or older or newer than the item with a given id. A read shall answer with the items, the first item's position, the view's total, and cursors for the next read in each direction, left out at the list's end. If the cursor's item is not in the list, then the read shall throw a `ListCursorError`. When a list changes, its change shall name the added items with their positions, the updated items and the removed ids, with the new total, instead of the whole list. Where a kept item's order among the kept items changed, the change shall name it as removed and added at its new position, so a client that applies the removed ids, then the added items in order, then the updated items, has the new list.

## Examples

- Given the list `c, b, a` (newest first), when 1 item is read from position 1, then the page holds `b`, starts at 1, has total 3 and both cursors.
- Given the same list, when 2 items older than `c` are read, then the page holds `b, a` and has no `older` cursor.
- Given the same list, when items newer than `z` are read, then a `ListCursorError` is thrown.
- Given the list `a` before and `b, a` after, when the change is computed, then `b` is added at 0 and nothing is updated or removed.
- Given the list `a, b` before and `b, a` after, when the change is computed, then one item is removed and added again at its new position, and applying the change gives `b, a`.
- Given `a, b, c` before and `c` edited and moved to the top after, when the change is computed, then `c` is removed and added at 0 with its new content, nothing is updated, and applying the change gives the new list.
