# Decision: the changesets rule asks for patch again after the 0.2.0 release

- Approval: the Paperclip task HAL-20856, where Liam is the reviewer; the 0.2.0 release (Version packages PR #2251) has merged
- Kind: internal
- Signature: pending

`maxBump` in `tooling/check/src/rules/changesets.ts` goes back from `minor` to `patch`, and `check.changesets-patch-only` and its tests are restored, because the one `minor` changeset for 0.2.0 has been consumed. A `minor` changeset fails `pnpm check` again until the board approves the next minor release.

## Covers

- check.changesets-patch-only
- tooling/check/
