# Decision: a many-user server answers the notices list

- Task: HAL-17819
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22013 (plan approved by Liam on 30 Nov, with the many-user scoping)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:3b9FpsLSiCdA4outNaD7gCMW90A774mNP8VI9AswDEvxKHUHEtvPuf9dLwpOqHkuBZGKroXgOn/qBHXWNlE2Ag==

## What changes

`server.end-user-routes` lists the routes a many-user server answers. It gains
`GET /api/notice-runs`, behind a session, which the served Studio's Notices read. The new
`server.notice-runs` says what it answers: for an end user, only the runs they started and only
those runs' routine and workflow names, plus the scope's monthly budget and this month's spend.

The allow-list test in `packages/host/server/src/end-user-routes.test.ts` and the route-table
test in `packages/host/server/src/route-table.test.ts` each gain the one row; no row is removed
and no test is weakened, skipped or deleted.

## Why

The plan approved on HAL-22013 brings the Inbox's Notices (failed routine runs and budget stops,
flow-inbox 8.1) to the phone. The route shows end users only their own runs and the scope's
budget totals, nothing about how the project is set up, so it fits the allow list's rationale.

## Covers

- server.end-user-routes
