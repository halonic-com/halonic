# Decision: an approve the shell couldn't confirm says why on the Inbox card

- Task: HAL-22589
- Approval: found in the words and a11y check of #7400 and #7396 (HAL-22586); Liam signs this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:vRfDskymcxxIhZHY+Bq4hb6j2oT4NQ85xi8SYEPnhjmZkxIsmgQlB+nD6R2KG+sEFO7Na4ItXKN+Zz32hEAVCw==

## What changes

When the person approves a risky inbox answer and the shell can't confirm the yes, the shell now
refuses the page's answer as `unconfirmed` with a reason, in place of passing on the host's
`not_approved`:

- `no-key`: the shell has no confirmer key (no keychain, or the key can't be read), so it sent an
  unsigned `no`;
- `other-key`: the host declined the shell's signed `yes`, so it keeps another key. shell.log names
  `LOST_KEY_FIX`, as it already did at registration.

The Inbox card shows "Couldn't record your decision." with what to do for that reason and no
**Try again**; its other answers stay. The two requirements and their examples change to match.

## Why

The same yes is refused the same way every time, so **Try again** can't help, and the reason was
only in shell.log. A signed `yes` the desk answers `declined` is the one sign the shell has that the
host keeps another key: registration's `taken` also comes back when the host keeps this shell's own
key. Nothing changes in what the host accepts: every answer still goes on the person's signed yes.

## Covers

- studio.src-tauri.risky-answer-confirm
- inbox.answer-refused
- apps/studio/src-tauri/src/agent_host_risky_answer_tests.rs
- packages/studio/features/inbox/src/ui/agent-item-refusals.test.tsx
