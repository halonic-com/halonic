# Decision: CI's Studio end-to-end job also runs the Inbox's browser tests

- Approval: Liam (workflow) on PR 7517, for HAL-22735
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:PPcxcyw+Spjp2HOfnM35JWGxwl0v1yX+9MZyQ4aH8bVk4APuM9quYTHdfklGiOi9Wlpm0UN4tO+7pRmWWSHKCQ==

## What changes

The `Studio end-to-end (Playwright)` job in `.github/workflows/ci.yml` gets one
more step, `Inbox lists that scroll in their own column`, which runs `pnpm e2e`
in `packages/studio/features/inbox`. The job's failure upload also keeps
`packages/studio/features/inbox/test-results`, like the other Studio packages
with browser tests.

## Why

The Inbox's long lists made the whole Studio window scroll (HAL-22735). The
cause is layout, which jsdom doesn't compute, so the regression test has to run
in a browser. The Inbox had no browser tests before, so CI never ran them.

## Security

- Only a step in an existing job is added; it runs the package's own script.
- No new permissions, secrets or actions.

## Covers

- .github/
