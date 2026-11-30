# paperclip-client.read-time-limit

- Status: active
- Since: unreleased
- Source: HAL-19577 (review of the shared task-list read on HAL-19334: one read that stalls, for example on a dead connection after the laptop slept, held every caller until the platform's `fetch` gave up)

When the Paperclip transport sends a read (`GET`), it shall abort the read and answer `offline` if the answer and its body have not been read within the time limit: 5 minutes for a card's picture, which can be 10 MB, and 30 seconds for any other read. The transport shall set no time limit on a write, which may have been applied even when it is cut short. When a read of the task list fails this way, the next read of the task list shall send a new request instead of waiting on the one that stalled.

## Examples

- Given Paperclip takes the request for the task list and never answers,
  when the provider reads the task list,
  then the read fails as `offline` after 30 seconds, and the next read sends a new request.
- Given a card's picture whose body is still arriving after 30 seconds,
  when the person opens the picture,
  then the read goes on, and fails as `offline` only if it hasn't ended after 5 minutes.
