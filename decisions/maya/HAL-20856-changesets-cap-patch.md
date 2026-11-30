# Decision: the changesets rule asks for patch again after the 0.2.0 release

- Approval: the Paperclip task HAL-20856, where Liam is the reviewer; the 0.2.0 release (Version packages PR #2251) has merged
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:anhxm5gI5hEWPUTr1mfFT4aLF6W20BMGO6YlLOsQp/QOF36KB5M9NPp0Fc08//XygIcCKrqDbrKjBK1un61aBA==

`maxBump` in `tooling/check/src/rules/changesets.ts` goes back from `minor` to `patch`, and `check.changesets-patch-only` and its tests are restored, because the one `minor` changeset for 0.2.0 has been consumed. A `minor` changeset fails `pnpm check` again until the board approves the next minor release.

## Covers

- check.changesets-patch-only
- tooling/check/
