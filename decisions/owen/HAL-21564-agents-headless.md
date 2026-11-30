# Decision: Agents leaves the renderer-free exceptions list

- Task: HAL-21564 (renderer prep row 3c of the plan on HAL-21548)
- Approval: HAL-21564, Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Oz39KmTtqFObchJbt3yq3M5QS+dtLz5WG2LH4HMe4kuipoS60gl7wiac+d9VSIF22BTj1ItQIh8DTXhpmnL/BA==

## What changes

- `tooling/check/renderer-free-exceptions.json`: the 18 entries for
  `packages/studio/features/agents` are removed, because those files no longer import React.
  The logic moved into React-free stores and watchers; the hooks moved to `.tsx` files.

**Trust:** the exceptions list is not a trust root (`trustRoots` in `src/guard/note-check.ts`).
The change only shrinks the list, so the `renderer-free` rule now checks more files, not fewer.

## Why

The plan on HAL-21548 moves feature logic off React so a second renderer (web, phone) can use it.
The exceptions list only shrinks as each feature is split; this is the Agents step.

## Tests

No test was skipped or weakened. The Agents tests all pass unchanged, and `pnpm check
renderer-free` reports no errors.

## Covers

- tooling/check/
