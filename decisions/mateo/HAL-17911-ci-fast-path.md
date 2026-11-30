# Decision: halonic opts into the CI fast-path check

- Approval: the task asks for this change (HAL-17911, from the board's merge-time report on HAL-17891); Liam approves and signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:MEIq5N7GpfXqMClK3XWURpfUs7ivebwJBZMl2tfcHc8672vKr4r9HRc57c4cSVh9uafXXIo6HSqBmNfp7IY3BQ==

## What changes

- New file `.github/ci-fast-path.json`: halonic's opt-in for the plugin's CI fast-path check. It names `ci.yml`, its jobs and the three patterns already on `main` (early file checks, signature-only reuse, fewer merge-group shards).
- No workflow changes. Nothing in CI reads this file yet. The check runs only when someone runs `node tooling/paperclip/src/cli/ci-fast-path.ts`, and in the package's own tests.

## Why

The plugin option has to work on a real repo. Halonic's own file, together with the test that runs the check against the real `ci.yml`, proves that. The design keeps the file next to the workflows it describes, so it sits under `.github/`.

## Tests

`tooling/paperclip/src/ci-fast-path/ci-fast-path.test.ts` reads this file and `ci.yml`, and expects all three patterns to come back wired.

## Covers

- .github/
