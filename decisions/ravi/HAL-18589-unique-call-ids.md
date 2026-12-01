# Decision: a tool call without an id gets a random id, not its index

- Task: HAL-18589
- Approval: HAL-18589; Nora reviews this PR, Liam approves this requirement edit by signing this note.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:ZO4RNEqd0BF0qw41GcNU4ncAGaWlw9r5Uml2bNV73lAY6QGN2TIvOj2ecHlu97IstL7F/m2Dzq1ghGIS+0DrAg==

## What changes

The requirement `model-openai.replies` said a tool call the server sends without an id gets
`call_<its index>`. It now gets `call_` and 32 random hex digits (a UUID without its hyphens),
new on every call, whole or streamed. That is 37 characters, within the 40 OpenAI accepts for a
tool call id, so a turn that falls back to an `openai` model after such a call still goes through.

## Why

With `call_<its index>` every first call in a turn was `call_0`. The Build chat keys `read_docs`
site cards and docs log lines by the call id, so a second turn's card for another host never
showed and the person could never answer it. A random id fixes that at the source, and the card
still shows the host that Allow changes.

## Covers

- model-openai.replies
