# Decision: the Changed chip's requirement covers a failed read, another workspace and Go to Files

- Task: HAL-21350
- Approval: Liam set this scope on HAL-21075 (his minor and Nora's round-2 minors and nits on #7008); he reviews it and signs this note as the CTO
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:DG6w3r+ICvoO34Cbiu+TiDUBBPzmVWNWtbogh50ZxzxAjPGT4eP4j5MW+9OEcG6fc6U7UASIUGV9jfZQWvOkBw==

## What changes

`files.code-list-changed-chip` (`packages/studio/features/files/src/requirements/code-list-changed-chip.md`) gets three clarifications; nothing it said before is dropped:

- The chip shows no number after a read that fails, and, when the column shows another workspace, until that workspace's first read answers. The first was already what the code did (Nora's nit); the second is Liam's minor (`useFilesToReview` kept the last host's `found`).
- While Changed shows neither line, the column shows no empty tree either, so the empty-workspace hint doesn't show under the chip (Nora's nit), and **Go to Files** moves the focus to the checked chip, which before had nowhere to go (Nora's minor).

## Why

Nora found these on #7008 after the requirement was written; Liam asked for them in this follow-up, as the chip becomes visible in the app here.

## Tests

No test was skipped or weakened. `code-list-changed-chip.test.tsx` adds Go to Files landing on the checked chip, the empty-workspace hint left out, and "Checking…" with its reset after a second failure; `use-files-to-review.test.tsx` covers the reset when the host changes.

## Covers

- files.code-list-changed-chip
