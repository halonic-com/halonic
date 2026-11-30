# Decision: a windows-check workflow on the Windows runner, and its verdict tests in the fast job

- Task: HAL-17808 (plan approved by Liam on the task)
- Approval: Liam approves this note in review on HAL-17808 (CI workflows are the guard's path; internal CI change, no board card)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:0AUzkNA8e8+M4YDrht+qEIc6W7fDuSwQVmLxHBFvPaFdBCyGCJ5NN3/Y/tfS4/vESMwGxIOEOo031xRzITBrDg==

## What changes

- A new workflow, `.github/workflows/windows-check.yml`, runs windows-check Part A (HAL-10975) on the self-hosted Windows runner (`[self-hosted, windows, halonic-win]`). It is `workflow_dispatch` only, with `permissions: contents: read`, `persist-credentials: false`, no secrets and no `ref` input, so it runs the dispatched commit on `main` and nothing else. The runner's job-started hook refuses any other ref anyway.
- The `fast` job's "Infra tests" step in `.github/workflows/ci.yml` adds `infra/windows-check/verdict.test.mjs` to its `node --test` line. Nothing else in `ci.yml` changes.

## Why

The board chose the Windows VM runner (HAL-16310, option C) so the team can run the windows-check without the board. Agents start the workflow and read the artifact. The verdict that decides pass or fail (`infra/windows-check/verdict.mjs`) must be tested on every pull request, so a change that loosens it fails CI. No check is removed or weakened; one test file is added to a step that already runs the other infra tests, and it takes under a second.

## Covers

- .github/
