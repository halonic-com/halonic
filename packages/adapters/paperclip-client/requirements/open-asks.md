# paperclip-client.open-asks

- Status: active
- Since: unreleased
- Source: Liam's decision on HAL-22476 (option A, condition 2: Paperclip returns no open asks without reading channels, and a test pins that)

When the open asks are listed, the Paperclip provider shall list none and shall send Paperclip no request, since no work line it gives asks the person. A channel's previews and unread counts shall keep reading its messages as before.

## Examples

- Given a Paperclip connection with Acme's tasks and a channel,
  when the open asks are listed,
  then they hold none, and Paperclip saw no request.
