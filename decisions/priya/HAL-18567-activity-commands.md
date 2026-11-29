# Decision: the Paperclip client may read a run's log, for commands and thinking

- Approval: /HAL/issues/HAL-18568 (the board approved commands and thinking, 25 Nov) with Julian's conditions on /HAL/issues/HAL-18569, and Liam's plan approval on /HAL/issues/HAL-18567
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:kweA1hOz8vzYfcT4S2SSBlB8y+wil0iolhI1Ma6fyQEgcNiqhoTrfwoHgCroutc6OoDxZvIl+B30KLPr0/QQDw==

The run control test pinned that no request reads `GET /api/heartbeat-runs/:run/log`. The board has
since approved showing a run's commands and thinking in the activity panel. That needs one new
read-only row, `readRunLog`. So the pin now says the log path is that row, and not a run control
request. Run control itself still never reads the log. Julian's conditions are covered by
`paperclip-client.run-steps` and its tests: output is dropped as the log is read, our own pass hides
known secret formats, a command the pass isn't sure about has no text, and nothing is kept outside
memory.

## Covers

- packages/adapters/paperclip-client/src/run-control.test.ts
