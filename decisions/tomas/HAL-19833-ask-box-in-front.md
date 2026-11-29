# Decision: a send gets the fast poll with no window in front

- Task: HAL-19833
- Approval: Liam approves this change on HAL-19833 (option 2, his decision of 29 Nov on that task). A team decision with no board card (HAL-2282 rule).
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:6bnKa0XQ2YCl4/fxYi3+h0emRiw0DMoUFhGWHtRsTYizs4vPkJ3R0hw6IswMhviHuPkoP+0fxxU1ITeAeJLfCA==

## What changes

After the person sends a message through the agent host, the host now reads Paperclip about
every 5 seconds while the chat waits for its agent, for at most 3 minutes, whether or not a
Halonic window is in front. Before, that fast rate applied only while a window was open, and
with none open the host kept its 2- or 5-minute rate.

The requirement `agent-host.paperclip-polling` is updated to say this, with a new example for a
send from quick ask's box. The test "keeps the 2-minute wait with the window closed, even right
after a send" in `packages/host/paperclip-sync/src/sync-scheduler.test.ts` checked the old rule;
it is replaced by "polls every 5 seconds after a send with no window open, then every 2 minutes
once none waits", and `apps/agent-host/src/messaging/desktop-messaging.test.ts` gains a test that
the host reads Paperclip 5 seconds after a send with no window in front. No other test was
weakened or skipped.

## Why

Found on HAL-19821 (finding D): opening quick ask's box takes the focus from Studio and
Messenger, which tell the host they're no longer in front, and the box tells the host nothing
(the shell lets it call only `read`, `send` and `changes`, HAL-19520). So the host polled every 2
or 5 minutes, and without Paperclip's live events an answer reached the box after the person had
given up. Liam chose this over letting the box report its focus: it keeps the box's security
boundary as it is, and it doesn't depend on the order in which two windows' focus reports reach
the host's single flag. The cost is up to 3 minutes of 5-second reads after a send while no
window is in front.

## Covers

- agent-host.paperclip-polling
- packages/host/paperclip-sync/src/sync-scheduler.test.ts
