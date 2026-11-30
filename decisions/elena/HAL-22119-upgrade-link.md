# Decision: the inbox's See usage hook leaves the renderer-free exceptions list

- Task: HAL-22119
- Approval: Liam reviews and signs this note on the review task for the pull request
- Kind: internal

## What changes

`tooling/check/renderer-free-exceptions.json` loses its entry for
`packages/studio/features/inbox/src/ui/use-see-usage.ts`. That file is deleted; its replacement,
`use-plan-account.tsx`, is a `.tsx` file, where importing React is allowed, so the exception would
be stale. No other entry and no rule in the check changes.

## Why

The plan-limit card's hook gained the Upgrade link and the "Ready to continue" re-read, and it
moved to `use-plan-account.tsx` with that change. The exceptions list only names files that still import React in
a `.ts` file; keeping an entry for a deleted path would let a future file at that path skip the
rule. Removing it makes the guard stricter, never looser.

## Tests

`pnpm check` on this branch reports no renderer-free error; its only error is this note's missing
signature, which the approver adds.

## Covers

- tooling/check/
