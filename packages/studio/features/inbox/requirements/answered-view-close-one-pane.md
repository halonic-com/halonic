# inbox.answered-view-close-one-pane

- Status: active
- Since: unreleased
- Source: HAL-22577 (design check on HAL-22372, first-run-flow section 6, "Empty Inbox after the first win" at every width); `inbox.answered-view-close`, `inbox.narrow-window`

While the Inbox shows one pane at a time (a phone or a window narrower than 900px, `inbox.narrow-window`), when an answered view's **Close** gives the Inbox its source's `afterClose` view (`inbox.answered-view-close`), the Inbox shall show that view under the Needs you list, since there is no item pane while nothing is open, without the list's empty line "Nothing is waiting for you.", which would say the same twice, and shall not draw it a second time in the hidden item pane. The view shall go from under the list when it would go from the item pane: once something waits, an item opens or **New request** asks for the form.

## Examples

- Given "You did it" in the place of run `r43`'s answered card in a 390px window, whose source gives an `afterClose` view with "Nothing needs you right now." and **Run again**,
  and nothing else waits,
  when you press its **Close**,
  then the list shows with focus on the Needs you heading, and under it "Nothing needs you right now." and **Run again**, once, and no "Nothing is waiting for you.";
  when you press **Run again**,
  then it opens its run's page, as it does beside the list in a wide window.
- Given the same, while "Send the refund?" still waits,
  when you press its **Close**,
  then the list shows "Send the refund?" and no `afterClose` view.
