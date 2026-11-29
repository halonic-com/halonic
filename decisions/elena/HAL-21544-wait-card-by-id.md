# Decision: the rail count step names the wait card step by its id, not its number

- Task: HAL-21544
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21544 (a wording fix found in review of #7053; a team decision with no board card)
- Kind: internal

## What changes

The requirement `studio-click-test.rail-count-step` said its step needs "step 40", the wait card
step. Click steps added before it have since moved that step to 49, so the number was wrong.
The requirement now says "the wait card step" (`wait-card`) instead. The step's `needs`, its
behaviour and its tests don't change. No test was weakened or skipped.

## Why

A step's place in the click test moves with every step added before it; its id doesn't. The
number went stale three times in one day (HAL-21544).

## Covers

- studio-click-test.rail-count-step
