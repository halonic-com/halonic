# Decision: the routine reviewer doesn't approve cloudflare-live and e2e-noise alone

- Approval: HAL-21600 (option 1; built on HAL-21601)
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:hJoRJj+nUuHOoYqnmfnr2tAAmwI+wPOgByqwsOSDmqxsxjN859XWJrELBIdNFu0pQLv/GxpLPfcwqJZK6fFWDw==

`packages/testing/cloudflare-live/` and `packages/adapters/e2e-noise/` ask for Julian's review in their own
`AGENTS.md` (HAL-6701; B1, HAL-12236), but the routing named the routine reviewer for pull requests there. Both
folders join the routine exclusions, so such a pull request goes to Julian, or to Liam over Julian's limits. The
requirement lists the two folders; nothing else in it changes.

## Covers

- paperclip.routine-review
