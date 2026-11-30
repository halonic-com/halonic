# Decision: the click test's Team step runs while Paperclip is connected

- Approval: Liam reviews and signs this note on HAL-22081
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:DIsI+8WjKu6n4rJOHaJx4uGYOaq4hjED7CRVwVqC1vs/rLotliJxzrhT3ZndXs2oItHtJfFqCJAFfgcKbjxQBw==

## What changes

`studio-click-test.messenger-team-step`: the step runs just after the Messenger's account pins step (step 14)
instead of just before the Messenger in Studio step (step 55). Everything the step clicks, waits for and
fails on stays the same; no example was removed or weakened.

## Why

The step has failed as `NO_TEAM_ROW` on every main run since it landed (#7165). It ran after the Disconnect
step, which signs Studio out of the test Paperclip, so the Messenger had no source and the Team listed no
agent. The Team lists the connected Paperclip's agents (`messenger.team-list`), so the step has to run while
Paperclip is connected, with the other Messenger steps.

## Tests

`messenger-team.test.ts` checks that the step runs after the message step and before Disconnect; it fails on
the old order.

## Covers

- studio-click-test.messenger-team-step
