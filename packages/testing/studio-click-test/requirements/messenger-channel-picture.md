# studio-click-test.messenger-channel-picture

- Status: active
- Since: unreleased
- Source: HAL-20212, from Nora's review of #6705 (HAL-20150): `messenger.channel-picture` is something a user sees, so a click step checks it in the running app

When the Messenger window lists the seeded channel, the click test shall read its row before it opens a chat, and shall fail the Messenger step as `NO_CHANNEL_PICTURE` unless the row holds a drawn front tile and a drawn behind tile of the channel's picture, naming the tile that is missing, or as `NO_CHANNEL` when the channel's row is not in the list at all.

## Examples

- Given a channel row with a drawn front tile and a drawn behind tile,
  then the step passes.
- Given a channel row with a single neutral tile,
  then the step fails as `NO_CHANNEL_PICTURE`, naming both tiles.
- Given a channel row with only its front tile drawn,
  then the step fails as `NO_CHANNEL_PICTURE`, naming the behind tile.
- Given a list with no channel row,
  then the step fails as `NO_CHANNEL`.
- Given a narrow window that draws no list once a chat is open,
  then the tiles are read before the chat opens.
