# Decision: the process-starts reason for apps/agent-host/src/main.ts names every code path

- Approval: the Paperclip task HAL-22398, where Liam is the reviewer
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:+nfgZZWNJ286BeqQ6DgTr5d08k3LS9B4eanmxea7DexjJBffTV8cXOTT9X6dSZUJHEQQJFzcNsLUyjlSx1OPCA==

The reason for `apps/agent-host/src/main.ts` in `tooling/check/process-starters.json` now describes both ways the file runs code, so the guard's allow-list matches the code. Only the reason text changes; the entry, its scope and the check's behaviour stay the same.

## Covers

- tooling/check/
