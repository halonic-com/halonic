# kit.list

- Status: active
- Since: 0.1.0
- Source: HAL-1289; HAL-19492 (a `plain` List follows `kit.list-plain`); base component specs 6, 18.3, 0.2, 23 A2, A6 and A10; HAL-1639 (kit T1 design check 3, F21 to F30); HAL-1995 (C20 and C21, drawn in HAL-1613); HAL-1966 (states page design check, L1 to L5); HAL-16895 (C348 A8: an error's reason wraps); HAL-17347 (Alt opens: flow-assistant 5.7); HAL-22137 (the current row's look: design check HAL-21867, finding 8, and the maintainer's OK on HAL-22138)

The kit's `List` shall render its rows as a named `grid`, named by its `heading` (drawn with `ListHeading` as the box's first line) or else by its `label`, one of which its type shall require, in one box with a 1px `border` and a 12px radius and rows divided by 1px `border` lines. A row shall be 56px high with a meta line, 40px without and 32px when `dense` (at least 48px with a 20px icon under a coarse pointer), padded 16px left and right, with an optional icon (20px, or 16px in a 32px `dense` row) or 28px avatar hidden from screen readers, a `text-body-strong` title, a `text-small` `fg-muted` meta line cut with an ellipsis, and an optional trailing chip or value. A row shall take the `surface-subtle` fill on hover and press, faded in with `transition-colors`, an inset 2px `accent` ring on keyboard focus, round the whole row including its checkbox and More button's cells, and, when selected, the `accent-soft` fill, a 2px `accent` bar at its start, inset 8px from a bordered box's rounded corners, an outline round the row in forced colours, and `aria-selected="true"`. The list shall be one Tab stop: the up and down arrow keys, Home and End shall move focus between rows, the right arrow key shall reach a row's More button and the left arrow key bring focus back, and none of them nor Space shall scroll the page, even where focus can't move. When the user presses Enter on a row or clicks it, the kit shall call `onOpen` with the row's id, except while an input method is composing; with Ctrl or Meta held, Enter, a click and a middle click shall call `onOpenInNewTab` instead, and do nothing without it; with only Alt held, Enter and a click shall call `onAltOpen` instead, and do nothing without it; with Shift held, and a middle click with Alt held, they shall do nothing. When the list allows selection, Space shall toggle the row, and so shall a click when there is no `onOpen`. When the list has both `onOpen` and `selection`, each row shall start with a checkbox cell, 44px wide (48px on a phone or under a coarse pointer) with the kit Checkbox 16px in, named "Select" and the row's title or the selection's own `verb` ("Stage classifier.ts"), checked while the row is selected; a click anywhere in that cell or Space on its box shall toggle the row without opening it, a click in the cell outside the box shall also move focus to the box, the left and right arrow keys shall reach the box as a cell of the grid, and the main cell shall stay the first Tab stop and still open the row. The row named by the list's `current`, such as the Runs app's open run, shall have the `surface-muted` fill with no accent bar, the outline round the row in forced colours and `aria-current="true"`, and shall still open on Enter or a click; being current shall change only its look, so with a `selection` its `aria-selected` and checkbox shall follow the selection, and a row that is both picked and current shall keep the selected look. An unavailable row's box shall stay focusable and be described by its reason but ignore clicks, and an error row's box shall stay selectable with its normal edge. A row's More button shall be named for its row ("More actions for Sorter"), 28px in a `dense` list, and always shown, in `fg-muted` until it is hovered, with its cell's line and fills reaching the box's edge. The box shall not clip its rows' focus rings. An `unavailable` row shall stay focusable and readable, with its title and icon in `fg-disabled` (`GrayText` in forced colours), its avatar at 45%, its reason in `fg-muted` in place of its meta line and linked to the row with `aria-describedby`, no hover or press fill and a `not-allowed` cursor, and shall not open or select. A row with an `error` shall show the reason in `danger` in place of its meta line, wrapped at any width and never cut, and a `danger` chip with its dot in place of its trailing part, and shall still open. When the focused row is removed, focus shall go to the row that took its place, else to the one before it. When there are no rows and the list has `empty`, the kit shall show that Empty state in place of the box, below the heading, with its title a heading level below the list's heading unless it names its own level; when the last row is removed while focus is in the list, focus shall go to the Empty state's title, and focus elsewhere shall stay where it is. When the presentation is `phone`, or `flush` is set, the list shall have no outer border or radius and its lines shall start at 16px, drawn as borders so forced colours keep them; on a phone rows shall be at least 56px high, padded 12px 16px (48px with 8px padding and a 20px icon when `dense`), the More button always shown, and a row with a More button shall put its trailing chip at the start of its meta line, or, for a row with an `error`, on a line of its own above the reason. A row with `wrap` shall wrap its title and meta line at any width rather than cut them, growing past its height, with its icon or avatar at the top beside the title, and a row with `metaDescribes` shall be described by its meta line with `aria-describedby`. A `plain` List shall instead draw its box, lines, titles, fills and current row as `kit.list-plain` says, and that look shall win over `flush` and the phone's.

## Examples

- Given a List of Sorter, Writer and Checker with focus on Sorter,
  when the user presses the down arrow key and then Enter,
  then focus is on Writer and `onOpen` is called with Writer's id.
- Given rows with a More button labelled "More actions for Sorter",
  when the user presses the right arrow key on Sorter,
  then focus is on Sorter's More button.
- Given a row with `error={{ reason: "File has an error", chip: "Error" }}`,
  when it renders,
  then its meta line reads "File has an error" in `danger` and a `danger` chip reads "Error".
- Given a phone List and a row with a More button and `error={{ reason: "Line 11: options needs at least one choice.", chip: "1 problem" }}`,
  when it renders,
  then the "1 problem" chip has a line of its own under the title and the whole reason wraps under it.
- Given a List with `onOpenInNewTab` and focus on Sorter,
  when the user presses Ctrl Enter,
  then `onOpenInNewTab` is called with Sorter's id and `onOpen` isn't.
- Given a List with `onAltOpen`,
  when the user Alt-clicks Sorter,
  then `onAltOpen` is called with Sorter's id and `onOpen` isn't.
- Given a row with `unavailable={{ reason: "Still downloading" }}`,
  when it renders,
  then its meta line reads "Still downloading" and the row's cell is described by it.
- Given focus on Writer, the second of three rows,
  when Writer is removed,
  then focus is on Checker.
- Given a List with `empty={{ title: "No agents yet" }}` and focus on Sorter, its only row,
  when Sorter is removed,
  then "No agents yet" shows in place of the box and has focus.
- Given a List with `onOpen` and `selection`,
  when the user clicks in Sorter's checkbox cell outside the box,
  then Sorter is selected, `onOpen` isn't called and focus is on Sorter's box.
- Given a List with `current="writer"` and a `selection` that holds Checker,
  when it renders,
  then Writer has the `surface-muted` fill, no accent bar and `aria-current="true"`, and Checker has the `accent-soft` fill and the bar.
