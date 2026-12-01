# Decision: the seat mover sets heavy builders' run caps within the board's ranges

- Task: HAL-19354
- Approval: the board's scope on HAL-19354 of 30 Nov ("a run-cap step driven by the burn projection: raise/lower heavy builder caps within the board ranges, +2/h max"). Liam approves the change in review on HAL-19354; Julian gives the security sign-off, since the step is a new kind of write with the board key.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:fFwoDk2wOts53Tv4wtzD8cdTeVQEOIXSAVcHGxdNdjb4rc/DqezzQ17ZBPmV0/VcGewhy+U9lmJ4f9JwSdezBw==

## What changes

A new requirement, `paperclip.seat-mover-run-caps`. The seat mover's pass gains a run-cap step
with its own mode (`seatMover.runCapMode`, `off` by default). For each agent the board saved a
range for (`seatMover.runCaps`, entries like `tomas=4-8`), it sets
`heartbeat.maxConcurrentRuns`:

- back into the range when it is outside it;
- to the bottom of the range at once when the agent's seat is full or filling (its 5-hour use,
  projected to the next reading, at or past the 5-hour stop, a recent `provider_quota` failure,
  or runs parked waiting for it);
- up by one when the projected use is below 50% and the seat's week is below the weekly stop, at
  most twice an hour.

Agents without a range are never touched, and neither is an agent the mover moves in the same
pass. In `act` the step reads the agent, leaves it if its cap changed since the read, and sends
the whole `runtimeConfig` back with only that number changed, the same PATCH the mover already
sends for a seat move.

## Why the write is safe

The step writes only `heartbeat.maxConcurrentRuns`, only for agents the board listed, and only
inside the board's range (1 to 20). It adds no capability, network host, secret, job, route or
tool: the board key and `PATCH /api/agents/:id` are the ones the mover already uses. With no
ranges, or the run-cap mode `off`, it changes nothing.

## Tests

`run-caps.test.ts` covers each rule: a raise on a seat with room, at most two raises an hour,
never past the top, no raise past the raise line or the weekly stop, the drop on a full or
projected-full seat, a cap brought back into range, agents without a range, cap or reading, and a
moving agent left alone; the write keeps every other field and leaves a cap changed since the
read; `off`, `shadow` (one comment, no write) and `act`; and reading the ranges. No test or
assertion is removed.

## Covers

- paperclip.seat-mover-run-caps
