# inbox.answered-view-close

- Status: active
- Since: unreleased
- Source: HAL-22406 (first-run flow check G4, HAL-22363; first-run-flow section 6, "Empty Inbox after the first win"); Liam's plan review on HAL-22374

When you close a view that took an answered card's place (`inbox.answered-view`), with its **Close** or with **Back to Inbox**, the Inbox shall empty the item pane and move focus to the Needs you heading, since the answered item has left the list and has no row to go back to. When the view's source gives an `afterClose` view and the view's **Close** closed it, the item pane shall show that view in place of what it shows with nothing open, such as the request form, until something waits in Needs you (the Inbox's own items and agents' cards), another item or agent's card opens or **New request** asks for the form; after that, the pane shall not show it again. While it loads, and if it can't load, the pane shall show what it shows with nothing open. When the `afterClose` view goes while focus is in it, focus shall move to the Needs you heading. When you close any other item, focus shall go back to the row it was open from, and the pane shall show what it shows with nothing open.

## Examples

- Given "You did it" in the place of run `r43`'s answered card,
  when you press its **Close**,
  then the pane empties and focus is on the Needs you heading, in the window's list column from 900px.
- Given the same view, whose source gives an `afterClose` view with "Nothing needs you right now.",
  and nothing else waits,
  when you press its **Close**,
  then the pane shows "Nothing needs you right now." and focus is on the Needs you heading.
- Given the same, while "Send the refund?" still waits,
  when you press its **Close**,
  then the pane shows what it shows with nothing open, without the `afterClose` view.
- Given that `afterClose` view in the pane,
  when you press **New request**, in the list's header, also in the window's list column,
  then the pane shows the request form with focus in Message.
- Given the request form in the pane after that Close, focus in Message and "Send the refund?" waiting,
  when the refund is answered elsewhere and nothing waits,
  then the pane keeps the form and focus stays in Message.
- Given that `afterClose` view in the pane with focus on its **Run again**,
  when a card arrives,
  then the pane shows what it shows with nothing open, focus is on the Needs you heading,
  and the `afterClose` view doesn't come back once nothing waits again.
- Given that `afterClose` view in the pane,
  when another item arrives, you open it and close it, and nothing waits again,
  then the pane shows what it shows with nothing open, without the `afterClose` view.
- Given "You did it" in a window under 900px,
  when you press **Back to Inbox**,
  then the list shows and focus is on the Needs you heading.
