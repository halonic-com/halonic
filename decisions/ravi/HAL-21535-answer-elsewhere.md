# Decision: a connection card with nowhere to answer it is left out of the Inbox

- Task: HAL-21535
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21532 (Liam's call: leave connection cards out on a plain `http` connection)
- Kind: internal
- Signature:

## What changes

`paperclip-client.item-kinds` said a `connection_intent` card's item has `answerElsewhere` when it has a
`webLink`, so without one (a plain `http` connection to Paperclip on this computer) it was still listed,
with no link and no way to answer it. Now the provider lists no item for such a card, as it already lists
no `task` item and no mention without a web link (`paperclip-client.board-tasks`,
`paperclip-client.board-mentions`). The requirement's wording says so, and it gains one example.

The test "gets no link when its task has no https page" becomes "is left out of the Inbox on a plain http
connection": it still makes two `expect` calls, now on the listed Inbox of an `http` connection. No test
was weakened or skipped.

## Why

An item with no link and no options is a dead card (HAL-18861). Liam decided on HAL-21532 to leave it out.

## Covers

- paperclip-client.item-kinds
