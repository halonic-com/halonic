# Decision: HostSettings reports this window's own saves through onUpdate; services.server-session-shell becomes active

- Task: HAL-21394
- Approval: Liam approved the plan on HAL-21394 as the CTO, reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:NdiLKGFoxbayy5DxkqfBqS/o78hddStY0WGMPMa6QEzs1tYLN06vFBieZitXyUMz3GM77rMLOf8rzRi4YBFKDg==

## What changes

- `HostSettings` in core/app gets `onUpdate(listener)`. It reports the keys whose value changed for this object's own `set` and `reset`, once saved and only when the value really changed (compared through JSON), plus the changes made elsewhere that `onChange` already reports. `onChange` keeps its behaviour and still never hears this object's own saves, so the keep-awake follower doesn't call the shell twice. New requirement `app.host-settings-updates`; `app.host-settings` is unchanged.
- The Inbox's `useServerChoice` subscribes with `onUpdate`, so a save in Settings › Your server in the same window turns "Set up your server in Settings first" into Run with Claude.
- `services.server-session-shell` goes from `draft` to `active`, as `inbox.run-with-claude` already is. Its text doesn't change.

## Why

On #6798 Liam found that an open Inbox card missed a Settings › Your server save made in the same window, because `onChange` only reports changes from other windows or the CLI. The fix belongs in core, where every Studio package can use it.

## Tests

No test was skipped, weakened or deleted. New: `host-settings-updates.test.ts` (own set, own reset, the same value saved again and a reset with nothing saved, a save the store refuses, a change elsewhere, a throwing and a stopped listener) and the Inbox regression test in `run-with-claude.test.tsx` ("offers Run with Claude once Settings › Your server is saved in the same window"), which failed before the fix.

## Covers

- services.server-session-shell
