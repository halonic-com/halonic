# Decision: a never-move agent leaves a full seat, together with the others

- Task: HAL-19354
- Approval: the board supervisor's audit of the live seat mover on HAL-19354 (29 Nov, 09:40 CET), finding 8: "The weekly stop should apply to every agent on the seat." Liam approves the change in review on HAL-19354.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:7HIsBcAxtySHQn6QqwXwy8l37CEloFshVHT9RwiKCXEwBNBVqa8ZWal1ibz+PGJCyLRB1Pnnx3z1TFHzMJrNCA==

## What changes

At 09:29 CET on 29 Nov a seat reached 95% of its week. The mover moved the reviewer on it
off for the weekly stop, but left the three timer agents there for more than ten minutes,
until the board moved them by hand. The timer agents are on the never-move list (`pinned`),
and the mover never moved anyone on that list, for any reason.

Now an agent on the never-move list still never moves for where it sits (an excluded seat,
a reviewer's seat, the heavy limit). It does leave a full seat: its 5-hour or weekly stop, a
`provider_quota` failure, its projection, or parked runs, the same usage reasons as everyone
else. These agents pick after everyone else, go to the seat another one of them already went
to when that seat may take them, so they stay together and keep one quiet seat, and never go to
a seat with a running heavy agent (item g the other way round). The rest of the checklist
applies to them as to any light agent.

## Tests

The new test "the weekly hard stop moves the timer agents too, together, never to a heavy
agent (09:29 CET)" in `plan-morning-audit.test.ts` replays the finding and fails on the code
before this change.

In `plan.test.ts`, the test "a paused agent and a pinned agent are never moved" expected a
parked pinned agent on a seat at 95% to stay. It is now "a paused agent is never moved; a
pinned agent moves only off a full seat": the same seats now move the pinned agent, and a new
assertion checks that a pinned agent on an excluded seat below every stop stays. No assertion
is removed. The requirement's "agents on the never-move list never move" changes the same way,
item g gains its second half, and one example is added.

## Covers

- paperclip.seat-mover-checklist
