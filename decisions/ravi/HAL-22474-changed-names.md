# Decision: a state-changed step may name the fields that changed

- Task: HAL-22474
- Approval: HAL-22474, Liam's OK on the plan; Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:eX3azqcRiC3505QinPTaBKxt8w9v9hsQ4Kh4n5NMIWhzVuZggzsIe66BQ9UltM7JHEto/oNStT7eZ+p9EMgcAg==

## What changes

- `ports.agent-messaging-actions`: an `action-result` step that failed with `state-changed` may
  carry `changed`, the names of the fields that changed since the requester looked, never their
  values. The check takes it only on a `state-changed` failure, with 1 to 20 names
  (`maxActionChangedNames`), each once and each a name `isActionKeptName` allows; otherwise it
  reports a problem that names the field and no name. One example is added.

The requirement only grows: every answer it took before is still taken, and no test was weakened,
skipped or deleted. Studio fills the field and the provider prints it in a later pull request.

## Why

The decision on HAL-22456 says a stopped gate returns only its cause and the names of the fields
that changed. The answer had no field for the names, so the requester learned only that something
changed. Names come from the reviewed definition, not from the service, and the same name rule as
kept fields keeps a value from riding along as a name.

## Covers

- ports.agent-messaging-actions
