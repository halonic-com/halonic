# Decision: the oauth-code rule finds its token request in linear time

- Approval: HAL-21895, the follow-up to the security review of halonic-com/halonic#7195; Liam approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:zpv8vMSpksLVyLrTGDn9z9mnKvaiB7QVDTZ2MorPTHJq0eEKWxnj2GfsclwHnfhIzhB5FfGA7wF0KE9PEGJYBQ==

The token-request part of the `oauth-code` secret rule no longer uses
lookarounds across the line. `LineGatedPattern` now gives a whole-word
regex and a pattern whose `secret` group holds the value. `findRuleMatches`
finds the word once per line and keeps a match when the first word ends
before it or the last word starts after it. The pattern consumes what it
matches, so its matches never overlap. The rule finds the same codes as
before, and all of its existing tests pass unchanged. On a hostile line
(`grant_type` and 20,000 `code="…"`) it took 15 s before and now takes
milliseconds. The leak guard in `tooling/check/` gains one test for this.

## Covers

- packages/core/std/src/secret-rules.ts
- tooling/check/
