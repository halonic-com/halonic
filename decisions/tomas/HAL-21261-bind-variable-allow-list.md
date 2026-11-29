# Decision: bind-secret's variable must end like a key

- Approval: Liam decided the allow-list on HAL-21260 and OKed the plan on HAL-21261; Liam
  approves this note by signing it
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:fLrKqOQXRCtiPEXLKSv1My0cAj84B+//Reeq0emZuzPLRCeakxfQSReMazRNXRv2VzpLsp0rB2BcZAwFxQ5gBw==
- Task: HAL-21261

## What changes

`action-catalog.paperclip-bind-variable` gains one sentence and three examples. The `variable`
of `paperclip.bind-secret@1` must now end with `_KEY`, `_KEY_ID`, `_TOKEN`, `_SECRET`,
`_PASSWORD` or `_PAT`. The deny list stays as it is, as the second check, so a denied name with an
allowed ending, such as `GIT_TOKEN`, is still refused.

In code, `bindableVariable`'s pattern gets one more lookahead, built from a new
`allowedVariableEndings` list. The length cap of 64 and the first letter stay.

## Why

The deny list keeps missing names whose value alone changes what an agent runs or where it
connects: `OPENCODE_CONFIG`, `OPENCODE_CONFIG_CONTENT`, `*_API_BASE` such as `AZURE_API_BASE`,
`RUSTFLAGS`, `GOFLAGS` and `RUSTC_WRAPPER`. An allow-list of key-shaped endings closes that whole
class instead of adding one name at a time.

## What doesn't change

The deny list, its sentence and its examples stay. The secret's own `name` keeps the plain
secret-name pattern. The requirement is still unreleased, so no released behaviour changes.

No test is weakened. In the test of names that are taken, `ENVIRONMENT_NAME` becomes
`ENVIRONMENT_KEY`. The old name has no allowed ending, so it is now refused. The new one keeps
what the test checks: a name that only starts like a denied one (`ENV`) is taken. New tests cover
each allowed ending, each name listed above, `MY_TOKEN_FILE`, a bare `_KEY`, `GIT_TOKEN` and the
length cap.

## Covers

- action-catalog.paperclip-bind-variable
