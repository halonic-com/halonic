# Decision: a Paperclip card waits until the kept keys are back

- Task: HAL-20429
- Approval: plan approved by Liam on HAL-20429 (https://paperclip.halonic.com/HAL/issues/HAL-20429), with two conditions: nothing may wait forever, and connections that don't say whether the keys settled count as settled. A team decision with no board card (HAL-2282 rule).
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:T/7OjtgyjISF4zzM2OMKK0DNxkbxd0S+OEC4kLnwCU5JiLjbM96D3zjEMq6G1AoSjJlaQ8PLpcXFwgIyO2XSDw==

## What changes

Right after Studio starts, a Paperclip connection lists as holding no key until the trust check
ends and the shell gives the kept key back. A Paperclip action card opened then was refused with
"this computer isn't signed in to `<host>`", and a moment later showed its steps. Now the card
waits in review mode, as it already does before the connections are first read, until the keys
are settled.

`AgentConnections` gets an optional `keysSettled()`. `HostAgentConnections` says the keys are
settled once the first restore ends, whether it succeeded or failed, or once a trust check ends,
a failed one included, and the workspace may not start a run (`restoreHeldBack`). Each time this
happens the listeners hear of it, so nothing waits forever. `RestoreTrust` and `WorkspaceTrust`
get `checkEnded()`, which is true after a failed check too. Connections without `keysSettled`,
such as test doubles, count as settled.

The requirements `services.paperclip-restore` and `action-steppers.paperclip-host` each get one
paragraph and one example. One test changes: "tells no one when no key came back" becomes "tells
the listeners once that the keys settled when no key came back". The listeners now hear that the
keys settled; the test still checks that no key came back and nothing is asked again. No test was
weakened or skipped.

## Covers

- services.paperclip-restore
- action-steppers.paperclip-host
