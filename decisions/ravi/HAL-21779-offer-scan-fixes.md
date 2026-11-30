# Decision: the aws-secret-key rule checks for a value before its lookbehind

- Approval: HAL-21779, the follow-up to the security review on halonic-com/halonic#7162 (comment 7262293689), which asks for the quadratic lookbehinds on long whitespace to be fixed; the package owner (Liam) approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:In1xgB59J10pJcZC3XyGiV47yGkbxYAV09De1SDOkL6odIazF4XciGp64QF1o+p6gFwockHm1Z2LhY/7kroLDA==
- Task: HAL-21779

## What changes

The `aws-secret-key` rule in `packages/core/std/src/secret-rules.ts` now starts with the
lookahead `(?=[A-Za-z0-9/+])`, ahead of its lookbehind. The rest of the pattern stays the same,
so it matches the same values in the same places. No other rule changes.

## Why

Before, the regex engine ran the lookbehind at every position of a line, and its `\s*` read back
across the whole whitespace run each time. On a line with 50,000 spaces that took 1.5 s, and
Julian measured 6.2 s at 100,000. Every value the rule matches starts with one of
`[A-Za-z0-9/+]`, so the lookahead fails at once inside a whitespace run, and the lookbehind
reads back across the whitespace only where a value can start. The scan is now linear. A test
in `packages/core/assistant/src/offer/scan.test.ts` scans 200,000 spaces before an
`aws_secret_access_key` value in under a second and still finds it. The kind is `user-visible`
because the guard asks for that kind on a change to its own paths. Users see no change in what
the rule finds.

## Covers

- packages/core/std/src/secret-rules.ts
