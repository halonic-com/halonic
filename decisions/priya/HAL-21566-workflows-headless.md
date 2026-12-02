# Decision: the Workflows feature leaves the renderer-free exceptions list

- Task: HAL-21566 (renderer prep row 3e of the plan on HAL-21548)
- Approval: HAL-21566, Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Hll6Doocx7vC3m+dJin/5qyARVZDulXVaRNzU8vBZA4JIL/aNbDPeMVXTjWfrwt/kFV/ihbu91U1/tCjwv81BQ==

## What changes

- `tooling/check/renderer-free-exceptions.json`: the 9 entries for
  `packages/studio/features/workflows` are removed, because those files no longer import React:
  their logic moved to plain stores and their hooks to `.tsx` files. No entry is added or
  loosened, and the `renderer-free` rule itself doesn't change.

**Trust:** the exceptions list is not a trust root (`trustRoots` in `src/guard/note-check.ts`).
The change only shrinks it.

## Why

The plan on HAL-21548 makes each feature's logic React-free so a second renderer (web, phone)
can use it. Removing the entries keeps the rule from letting React back into these files.

## Tests

No test was skipped or weakened. The rule fails a stale exception, so `pnpm check` confirms that
none of the 9 files imports React any more.

## Covers

- tooling/check/
