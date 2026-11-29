# Decision: the sandbox status row says what is unfinished

- Task: HAL-13321
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-13321 (SB7 from Sofia's C410 review, HAL-14518; plan approved by Liam on HAL-13321)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:TOXNXS2Nfp5PksTvmkzaIHlhEFKkBuXSADPsUk1b/QTRG5030CBZJ7e6ZuCaoBTJVsYmgxEO2qJFPuo/H2FwAw==

## What changes

A saved sandbox that needs setting up for a reason other than the Windows restart read only
"Needs setting up" in Settings › Agent sandbox, while its header badge said "Sandbox: setup
unfinished". The row now also says what is unfinished, in the backend's own sentence ("The sandbox
isn't ready: bubblewrap isn't installed."), or "The sandbox isn't ready." when the backend gives
no sentence.

The requirement `settings.sandbox-status-view` gains that sentence and its example. One test's
expected line changes from none to the sentence, and a new test covers the plain sentence. No test
was weakened or skipped.

## Why

The badge and the row describe the same state, so they should both say it (C410 SB7). The row
reuses the sentences the choice cards already show, so no new wording is added.

## Covers

- settings.sandbox-status-view
