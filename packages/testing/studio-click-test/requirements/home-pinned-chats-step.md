# studio-click-test.home-pinned-chats-step

- Status: active
- Since: unreleased
- Source: HAL-22607, the click-test step for `home.pinned-chats` (HAL-22565)

The click test shall, in a 1280 × 800 window, open Home and start four AI chats from its "New chat", each sent one message from the new draft's own box that gives it its title, because Home doesn't list an empty draft and "New chat" reuses one. It shall pick **Pin chat** in the ⋮ menu of three of them, one at a time and in an order other than the one it started them in, so the list's newest-first order can't pass for the last pinned first, and read that "Pinned" in Home's list column then holds those three, the last pinned first, then pick **Pin chat** for the fourth and read that "You can pin up to 3 chats." shows and "Pinned" still holds the three without the fourth. It shall fail the step as `NO_HOME` when Home isn't on the rail, as `NO_NEW_CHAT`, `NO_CHAT_BOX` or `NO_SEND` when a chat can't be started, as `CHAT_NOT_LISTED` when a sent chat isn't listed, as `NO_PIN_CHAT` when the ⋮ menu offers no Pin chat, as `NOT_PINNED_FIRST` when a pinned chat isn't first under "Pinned", as `PINS_OUT_OF_ORDER` when "Pinned" doesn't hold the three in that order, as `NO_PINS_FULL` when the fourth pin shows no message, and as `FOURTH_PINNED` when it doesn't keep the three. When the step passes, the click test shall keep the screenshot the step took in the wide window as the step's screenshot, instead of one taken after the window is narrow again, so it shows Home's list with the three pinned.

## Examples

- Given four chats started and three pinned in the order three, one, two,
  then "Pinned" reads two, one, three, the fourth pin shows "You can pin up to 3 chats.", and the step passes with the wide window's screenshot.
- Given "Pinned" reading two, three, one, the earlier pins newest chat first,
  then the step fails as `PINS_OUT_OF_ORDER`.
- Given a fourth pin that shows no message,
  then the step fails as `NO_PINS_FULL`.
- Given a step that passes with a screenshot of its own,
  then the runner saves that one as the step's screenshot.
