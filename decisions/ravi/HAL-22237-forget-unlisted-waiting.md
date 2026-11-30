# Decision: the agent host forgets a waiting tool its server no longer lists

- Approval: the plan is approved on HAL-22237; Liam approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:jIoPHXtBg5L0TKRKgkzRe1Gn91Futuiaw/oP/TO93+IJzvAhp4VdERBMqaQGBJNM9Rg8y5iijLLc5rlGU2ZjAw==
- Task: HAL-22237

## What changes

`agent-host.tool-approval-routes` gains `POST /v1/tool-approvals/forget-waiting`, which takes a
source and the names its latest listing holds, and forgets the waiting versions of every other tool
of that source. So the `…/waiting` route now answers every tool noted waiting and not approved,
revoked or left out of a later listing of its source since. `agent-host-client.tool-approval-store`
asks the host's new route for the port's new `forgetWaitingExcept`. Approvals are unchanged: a tool
that comes back unchanged is on again.

## Why

Since #7329 the Library shows the host's waiting list under "Off until you review them". A tool its
server renamed or removed stayed there for good, and Review tools never showed it, so the person
couldn't clear it (review finding on #7329). The engine forgets nothing when the listing was refused
whole or an approval can't be read, so a cut-off listing doesn't wipe the versions that tell a tool
its server keeps changing.

## Covers

- agent-host.tool-approval-routes
- agent-host-client.tool-approval-store
