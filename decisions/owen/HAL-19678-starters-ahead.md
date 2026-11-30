# Decision: a stale process-starters entry warns, and the ToolScript worker's entries land ahead of its code

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-19678 (Liam approved the entries on #7251)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:m3JvyFBUl7bGLzYEIEURkMv8nWB8nLPYgkbQo+D04q3gugQbE+zVA+BgWOsd++Bl0I8EjQ4+xXiUPTatIxHPBA==

CI checks `process-starts` with the base's copy of `process-starters.json`
(HAL-5884). A new entry can already merge before its code, because an entry
whose file doesn't exist only warns. The other direction couldn't merge at
all: code that stops starting processes failed the base's copy, which still
names the file, and the entry couldn't go first while the file still starts
processes. #7251 (ToolScript worker threads to worker processes) needs both
directions.

- `tooling/check/src/rules/process-starts.ts`: an entry whose file no longer
  starts processes is a warning only when the lists come from the base
  (`--lists-from`, the base's copy in CI). Against the tree's own list it is
  still an error, so the pull request that stops a file starting processes
  removes its entry and no open slot stays behind (Liam's review on #7261).
  A file that starts processes without an entry is an error in both runs.
  `CheckContext` gets `listsFromBase` for this. `tooling/check/src/lib/context.ts`
  is imported by the guard commands, so this is a trust-root change: it needs
  both guardians' signatures.
- `tooling/check/process-starters.json`: adds `worker-process.ts` and
  `worker-watch.ts` of `toolscript-quickjs-node` ahead of #7251, with the
  reasons Liam reviewed there.

The stale-entry test now covers both runs: an error against the tree's own
list, a warning against the base's. No other test changed.

## Covers

- tooling/check/
