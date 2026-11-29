# Decision: core packages may not take layer words, group words or app folder names

- Task: HAL-21495 (from the package naming review on HAL-21493)
- Approval: HAL-21495, reviewed by Julian; Mateo checks the note on its review task
- Kind: user-visible
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:D/IDyCOFWo30KLqr2GPg6Y6CUCjCtSI2cuiI085EhQGALhFeNUnC/nUEhdDHYmfSvDnB4V5aNzvzjZg2GlF+DA==
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:bAmm8/M3mQfWW5/Ffu+f+qUh0UVXYKv7pkgcsgcixildkgYGAPo0JCruTC66X6NLubQfifu4WH8Qck5z0L3yBQ==

## What changes

- `tooling/check/src/lib/layout.ts`: `reservedCoreNames` grows from `root` and `host` to also
  hold the layer words (`core`, `adapters`, `targets`, `apps`), the group words (`adapter`,
  `target`, `studio`, `testing`, `tooling`), the app folder names (`agent-host`, `cli`, `studio`)
  and the CLI's package name (`halonic`, through `cliPackageName`). `app` stays free, because
  `packages/core/app` is the app services package.
- `tooling/check/src/rules/packages.ts`: the error lists the names with commas instead of "or".
- `docs/guides/checks.md` lists the new names.

**Trust:** `layout.ts` is a `lib/` helper the guard commands import, so it is a trust root and
this note needs both guardians. The change only adds names a core folder may not take; no rule
gets looser, and no package on `main` uses any of the new names (`pnpm check` passes).

## Why

A core package is named `@halonicjs/<folder>`. Without these names, `packages/core/studio` would
be `@halonicjs/studio`, which reads as the Studio layer or the Studio app, and
`packages/core/adapters` would be `@halonicjs/adapters`, which reads as the whole adapter layer.

## Tests

No test was skipped or weakened. `layout.test.ts` covers every new name, and a new test fails
when an `apps/*` folder with a `package.json` isn't reserved, so a new app can't be missed.
`targets.test.ts` checks that `runChecks` refuses `packages/core/` folders named `studio`,
`cli`, `agent-host`, `testing` and `adapters`.

## Covers

- tooling/check/
