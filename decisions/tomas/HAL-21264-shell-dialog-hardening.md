# Decision: the click test's step 9 names the shell's "Approve this?" confirmation in its requirement

- Approval: Nora left this for a follow-up in her approval of #6972 (HAL-21189), on HAL-21264;
  Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:e5umddbzUsPlLtQOVcmJDupSTQ3E751ibJw+8KAqjZ1ewIEvA6S4fce2+YW6SI/hZIGvsGfF9xSpNDnwKh0oCA==
- Task: HAL-21264

## What changes

- Requirement `studio-click-test.paperclip-steps`, clause 9, says that Approve answers the seeded
  card once the click test says yes in the shell's own "Approve this?" dialog. Since #6972 the
  step already does this (`confirmApproveInShell`); the requirement didn't say so.
- One example is added: given an Approve after which the shell's "Approve this?" dialog never
  shows, step 9 fails as `NO_SHELL_CONFIRMATION`, with the shell log. The existing test "fails as
  NO_SHELL_CONFIRMATION, with the shell log, when the shell's confirmation never shows" checks it.
- The Source line adds HAL-21189 and HAL-21264.

## Tests

No requirement was retired or weakened and no test was skipped or deleted; every earlier sentence
of the requirement stays true. A new test file, `src/shell-dialog.test.ts`, checks
`pressShellDialog`'s outcomes for exit 0, 3, 4, 1 and a null code with a fake PowerShell runner.

## Covers

- studio-click-test.paperclip-steps
- packages/testing/studio-click-test/requirements/paperclip-steps.md
