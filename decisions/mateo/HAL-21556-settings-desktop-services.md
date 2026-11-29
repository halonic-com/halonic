# Decision: the updater's tests move with the updater into studio-services

- Task: HAL-21556 (renderer prep row 2b of the plan on HAL-21548)
- Approval: HAL-21556, Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:59peM6f81v5z76GhbYfITkduUufUYVA1hpJHvtgsgUZXvqeqd+EMYFnsslOZlcYZV4nIvbQCvYZlYQe4CpvPAQ==

## What changes

- `TauriUpdater`, the `UpdaterHost` interface and the update status types move from
  `@halonicjs/studio-feature-settings` to `@halonicjs/studio-services`, so Settings reaches the
  desktop shell only through its `UpdaterService` key. Behaviour is unchanged.
- `packages/studio/features/settings/src/updater/tauri-updater.test.ts` moves, unchanged, to
  `packages/studio/services/src/tauri-updater.test.ts` (5 tests, `settings.updater-interface`).
- The test "asks the shell's update_set_track command" moves from
  `packages/studio/features/settings/src/updater/about-update-track.test.tsx` to the same new file,
  still under `settings.about-update-track`, with the same assertions. Its status value is built
  with that file's helper instead of the About test's `statusOf`.

**Trust:** none of these files is a trust root. No requirement changes.

## Why

The tests follow the class they test: `TauriUpdater` now lives in `studio-services`, whose
coverage floor (100 % lines and branches) needs its own tests to cover it. Keeping a copy in
Settings would test the same class twice.

## Tests

No test was skipped, weakened or dropped: the 6 tests run in `studio-services`, with the same
requirement ids and the same assertions. The guard counts them per file, so it sees one file
gone and one test fewer in the About test.

## Covers

- packages/studio/features/settings/src/updater/tauri-updater.test.ts
- packages/studio/features/settings/src/updater/about-update-track.test.tsx
