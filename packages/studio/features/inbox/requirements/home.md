# inbox.home

- Status: active
- Since: unreleased
- Source: HAL-1218, HAL-12615; UX checklist part 1 (HAL-1323), 1.9 and 1.15; ux-checklists-approvals (HAL-1250) 2.5; the board-approved HAL-19192 sketches as Sofia's design check on HAL-20395 read them (task HAL-20396); rail flows line 26 (HAL-20673); the flow check HAL-21406

The Inbox feature shall add Home's Needs you, whose heading count shall be the workspace Inbox's, heard as "Needs you, 1 waiting", and change with it. Needs you shall show the Inbox's rows, newest first, as the Inbox page shows them, with no button on a row and without the page's unread mark (`inbox.read-marks`): Home doesn't say which items are new. When you open a row with Enter or a click, the Studio shall open the Inbox with that item's card open. Needs you shall show the first three rows, on a phone and on a computer alike, then, when more wait, **See all N in Inbox**, which opens the Inbox. When nothing waits, Needs you shall keep its heading, without a count, and show "Nothing is waiting for you." Until the Inbox's first list loads, Needs you shall show its loading rows; when that load fails, it shall show "Couldn't load what needs you" with **Try again**, which loads the Inbox again. A later failed load shall keep the rows as they were. When it failed because the served Studio's sign-in ended, Needs you shall show the Inbox list's line over its rows, "Sign in again to list what waits for you.", in a polite status that is there before the line, so a screen reader reads it once.

## Examples

- Given one run waiting for an OK on `create_note`,
  when Home opens,
  then Needs you reads "Needs you, 1 waiting" and shows the row "Sorter wants to use create_note (notes-mcp)".
- Given a run of Support reply waiting at a person step,
  when Home opens,
  then its row reads as in the Inbox: "Approve this reply?" over "Support reply · run 891b5a · a person step", with "2 h" at its end.
- Given that row,
  when you press Enter on it,
  then the Inbox opens with that item's card open.
- Given five items on a phone or a computer,
  when Home opens,
  then Needs you shows three rows and "See all 5 in Inbox", which opens the Inbox.
- Given three items,
  when Home opens on a computer,
  then Needs you shows three rows and no "See all" link.
- Given nothing waiting,
  when Home opens,
  then the heading reads "Needs you" and the section says "Nothing is waiting for you."
- Given the engine isn't answering,
  when Home opens,
  then Needs you shows "Couldn't load what needs you", and Try again loads the Inbox again.
- Given a served Studio's Home showing one waiting row,
  when the sign-in ends and the Inbox loads again,
  then Needs you keeps the row under "Sign in again to list what waits for you.", read once.
