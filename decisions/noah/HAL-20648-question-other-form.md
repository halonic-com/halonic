# Decision: Paperclip question cards keep "Other" and free-text options

- Approval: /HAL/issues/HAL-20735 (plan for HAL-20648, approved by Liam)
- Kind: user-visible
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:1qL6PS07+9KDEKkj4DgW1P2IfyKvRiHVGDKPf246uo474Uyj4lnsseRzI5tonv09IUBzhnoqKbkxajCDG+oFDg==

Paperclip asks `ask_user_questions` questions with `allowOther: true` or
options with `freeText: true`, and takes the written answer back as
`otherText`. `paperclip-client.question-cards` dropped both, so the Studio
showed no "Other" choice and no text field.

The requirement now keeps both flags, and maps a card with one single-select
question that takes a written answer to `questions` instead of plain
`options`, since plain options have no text field. It builds on the port's
`ports.agent-messaging-questions` (decision note
`noah/HAL-20648-question-other.md`). Paperclip sends `allowOther` together
with one free-text option; the provider keeps both as sent, and the kit's
form shows that option as the question's one written choice
(`kit.question-form-written`), so a card never shows "Other" twice. The
examples add both wire shapes and how a card answered in Paperclip reads
back. `inbox.question-cards` and `messenger.question-cards` now say their
form's cards may also be ones answered in writing.

Nothing is weakened: every card mapped before maps the same way, unless
Paperclip marked it for a written answer.

## Covers

- paperclip-client.question-cards
- inbox.question-cards
- messenger.question-cards
