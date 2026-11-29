# studio-click-test.messenger-account-pins

- Status: active
- Since: unreleased
- Source: HAL-21348, the click step for `messenger.pinned-chats`' hidden pins (#7015, HAL-21052)

When the click test runs the account pins step, it shall sign in a second account from Settings › Connections as the add-account step does, and fail the step with that step's codes when it can't. It shall then pick the switcher's last account, open the seeded chat in the Halonic Messenger's window and pin it. It shall pick the switcher's first account and pin the seeded chat and two more seeded chats, reading each row under "Pinned", and shall fail the step as `PINS_FULL_TOO_SOON` when "You can pin up to 3 chats." shows after the third. It shall pick the last account again and fail the step as `OTHER_PIN_GONE` unless the seeded chat is still under "Pinned". Whatever the pins read, it shall then disconnect the last connection in Settings › Connections, confirm, and wait for one more row that is signed out or not connected, failing the step as `NOT_DISCONNECTED` when none shows. With the pins and the disconnect passed, it shall pick the first account, pin a fourth seeded chat and fail the step as `PINS_NOT_FULL` unless "You can pin up to 3 chats." shows. Last, whatever happened before, it shall pick the first account, unpin each of its pinned chats and fail a step that passed so far as `PINNED_STAYED` when "Pinned" still shows. Each Messenger part runs in a 1280 × 800 window, as the Messenger list steps do. Where a chat's row, Pin chat or Unpin chat can't be clicked, the click test shall fail the step as `NO_CHAT`, `NO_PIN_CHAT` or `NO_UNPIN_CHAT`; where a pinned chat's row doesn't show under "Pinned", as `NOT_PINNED`; where the account switcher or an account in it can't be clicked, as `NO_SWITCHER` or `NO_ACCOUNT`.

## Examples

- Given a Messenger that pins in each account, keeps the other account's pin, and shows "You can pin up to 3 chats." only for the 4th pin after the disconnect,
  then the step passes, disconnects the added account once and unpins the first account's three chats.
- Given a Messenger that shows "You can pin up to 3 chats." after the first account's third pin,
  then the step fails as `PINS_FULL_TOO_SOON`, and still disconnects the added account and unpins.
- Given a Messenger that loses the second account's pin once the first pins three,
  then the step fails as `OTHER_PIN_GONE`.
- Given a Messenger that pins a 4th chat with no "You can pin up to 3 chats.",
  then the step fails as `PINS_NOT_FULL`.
- Given a Disconnect that leaves the added account connected,
  then the step fails as `NOT_DISCONNECTED`.
- Given a sidebar with no account switcher,
  then the step fails as `NO_SWITCHER`.
