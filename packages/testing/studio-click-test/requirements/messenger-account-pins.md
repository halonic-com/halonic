# studio-click-test.messenger-account-pins

- Status: active
- Since: unreleased
- Source: HAL-21348, the click step for `messenger.pinned-chats`' hidden pins (#7015, HAL-21052)

When the click test runs the account pins step, it shall first read the source of the chats the Halonic Messenger's window lists, while the Connect Paperclip step's account is the only one connected, and fail the step as `NOT_ONE_SOURCE` unless it lists exactly one, or when the read fails. It shall then sign in a second account from Settings › Connections as the add-account step does, failing the step as `NO_SETTINGS` when Settings doesn't open and with the add-account step's codes when the sign-in fails.

Each time it picks an account in the account switcher, it shall wait until the list shows only that account's chats, read from each row's source, and fail the step as `NOT_SWITCHED` when it doesn't; a read that fails shows no account. Before each pin but the last, it shall wait until the list shows exactly one row for that chat and fail the step as `NOT_ONE_ACCOUNT` when it doesn't. After each pin it expects to take a place, which is every pin but the last, it shall fail the step as the part's own code when "You can pin up to 3 chats." shows, and as `NOT_PINNED` when the chat's row doesn't show under "Pinned".

It shall pick the switcher's last account and pin the seeded chat, then pick the first account and pin the seeded chat and two more seeded chats, failing as `PINS_FULL_TOO_SOON` when the note shows in either account. It shall pick the last account again and fail the step as `OTHER_PIN_GONE` unless the seeded chat is still under "Pinned". Whatever the pins read, it shall then disconnect the last connection in Settings › Connections, confirm, and wait for one more row that is signed out or not connected, failing the step as `NO_SETTINGS` or `NO_DISCONNECT` when Settings or a Disconnect can't be opened or clicked, and as `NOT_DISCONNECTED` when no such row shows. With the pins and the disconnect passed, it shall pick the first account, unpin the third chat it pinned, and pin a fourth seeded chat, failing as `REMOVED_PIN_COUNTS` when the note shows: the removed account's pin doesn't count. It shall then pin the third chat again and fail the step as `PINS_NOT_FULL` unless "You can pin up to 3 chats." shows.

Last, whatever happened before, it shall pick the first account, unpin each of the four chats it may have pinned that shows under "Pinned", fail a step that passed so far as `PINNED_STAYED` when "Pinned" still shows, and open the seeded chat again, as the Messenger pins step leaves it, failing a step that passed so far as `NO_CHAT` when it can't. Each Messenger part runs in a 1280 × 800 window, as the Messenger list steps do. Where a chat's row can't be clicked or its chat doesn't open, the click test shall fail the step as `NO_CHAT`; where Pin chat or Unpin chat can't be clicked, as `NO_PIN_CHAT` or `NO_UNPIN_CHAT`; where the account switcher or an account in it can't be clicked, as `NO_SWITCHER` or `NO_ACCOUNT`.

## Examples

- Given a Messenger that pins in each account, keeps the other account's pin, and shows "You can pin up to 3 chats." only for the 4th pin after the disconnect,
  then the step passes, disconnects the added account once, unpins the first account's chats and leaves the seeded chat open.
- Given a Messenger that shows "You can pin up to 3 chats." after the first account's third pin,
  then the step fails as `PINS_FULL_TOO_SOON`, and still disconnects the added account and unpins.
- Given a Messenger that loses the second account's pin once the first pins three,
  then the step fails as `OTHER_PIN_GONE`.
- Given a Messenger that pins a 4th chat with no "You can pin up to 3 chats.",
  then the step fails as `PINS_NOT_FULL`, and unpins all four chats.
- Given a Messenger that counts a removed account's pin toward the shown account's 3,
  then the step fails as `REMOVED_PIN_COUNTS` when the fourth seeded chat takes the unpinned one's place.
- Given a Messenger whose list keeps the first account's chats after the second is picked,
  then the step fails as `NOT_SWITCHED` and pins nothing in the second account.
- Given a Messenger whose rows' sources can't be read once the second account is signed in,
  then the step fails as `NOT_SWITCHED` and pins nothing in the second account.
- Given a Messenger whose rows' sources can't be read at the start,
  then the step fails as `NOT_ONE_SOURCE` and adds no account.
- Given a Messenger that lists both accounts' chats whichever is shown,
  then the step fails as `NOT_ONE_ACCOUNT`.
- Given a Disconnect that leaves the added account connected,
  then the step fails as `NOT_DISCONNECTED`.
- Given a sidebar with no account switcher,
  then the step fails as `NO_SWITCHER`.
