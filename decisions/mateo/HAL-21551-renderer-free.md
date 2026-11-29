# Decision: a renderer-free check keeps new Studio code ready for a second renderer

- Task: HAL-21551 (renderer prep row 0b of the plan on HAL-21548)
- Approval: HAL-21551, Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:DAAYxGngoS7rEdVC2vU0S0HOdPavqrlUyoBceBRFvC9Q+uTnun19dh1oyf22xXP+UFuhL3P8WhYiWCqyG1qICg==

## What changes

- `tooling/check/src/rules/renderer-free.ts` (new) and `src/rules/all.ts`: a `pnpm check` rule
  `renderer-free`. A Studio feature's non-test `.ts` file may not import `react`, `react-dom` or
  their subpaths; outside `@halonicjs/studio-services`, no Studio package may import
  `@tauri-apps/*` or read the global `localStorage`. Packages are found by `halonic.layer` and
  `name` in `package.json`, not by folder. Tests, test helpers (`*.test-helper.ts`,
  `test-support/`), `e2e/` and tool config files are exempt.
- `tooling/check/renderer-free-exceptions.json` (new): the 128 files that break the rule on `main`
  today, each with its uses and a reason. An entry for a use its file no longer has fails the
  rule, so the list only shrinks.
- `tooling/check/requirements/renderer-free.md` (new): requirement `check.renderer-free`.
- `tooling/check/src/rules/process-starts.ts`: `asRecord` and `onlyKeys` are exported, so the new
  list is read just as strictly. Nothing else changes there.
- `tooling/check/src/test/fixture-repo.ts`: fixture repos get an empty exceptions list, as they
  already get an empty `process-starters.json`.

**Trust:** none of these files is a trust root (`trustRoots` in `src/guard/note-check.ts`). The
change adds a rule and loosens none.

## Why

The Studio is getting a second renderer (web, phone). Feature logic can only move to it when it
doesn't depend on React or on the desktop shell, so the rule stops new code from adding those
ties while the renderer prep removes the existing ones.

## Tests

No test was skipped or weakened. `src/test/renderer-free.test.ts` adds 10 tests, among them a new
React import in a feature `.ts` file, a `localStorage` use outside studio-services and a stale
exception, each failing the rule.

## Covers

- tooling/check/
