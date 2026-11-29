# Decision: four requirements say what `noteRequired` means on a question's option

- Task: HAL-21594
- Approval: follow-up agreed in the review of #7105 (HAL-20649, round 1); the reviewer of the pull request on HAL-21594 signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:zcZyqYVUQY4HpxeGjNzIh6H7JHSKiJJT8kunXQnX/akRd+CSwW3YVUJ97beT0SsbTXtN7y8sBFsB0NL/6jDrBA==

## What changes

Only words change. No code path, test or golden file changes, and no app behaves differently.

Since #7105 a Paperclip verdict card's question options can have `noteRequired` (and Reject a `noteLabel`). The kit's question form shows a note field for them, in the Inbox and in the Messenger, and the note travels in that question's answer's `text`. Four active requirements still read as if only an item's whole-item options carry notes:

- `paperclip-client.option-notes` said "Other options shall have no note." It now says that of an approval's and a confirmation's other options only, names the budget override's Approve (its new limit, `paperclip-client.budget-incidents`) as the exception, and points to `paperclip-client.verdict-reason` for a verdict card's question options.
- `messenger.option-note` said the Messenger leaves out of a card every option with `noteRequired`. It now says that of a card's whole-item `options`, which is what the code filters, and says a question's option with `noteRequired` is offered in the chat with the question form's note field (`kit.question-form-note`).
- `paperclip-client.card-kinds` said of `requireReasonOn` "(reject when it lists none)". It now uses the words of `paperclip-client.verdict-reason`: "reject when the card has no such list; none when the list is empty", which is what the provider does.
- `ports.agent-messaging-option-note` said the note travels in the option answer's `note`. It now says that of a whole-item option, and that a question option's note travels in that question's answer's `text`.

The doc comments in `packages/core/ports/src/agent-messaging.ts` and `agent-messaging-questions.ts` say the same, and that `questionsAnswerFits` doesn't check a question option's `noteRequired`: the app asks for the note and the source's provider sends nothing without it.

## Why

The requirements should describe what the code does. Each of the four was written before question options could need a note, so each was true then and is too wide or too narrow now. The port keeps its behaviour: whether `questionsAnswerFits` should check a question option's `noteRequired` is a separate change to the port, not part of this wording fix.

## Covers

- paperclip-client.option-notes
- messenger.option-note
- paperclip-client.card-kinds
- ports.agent-messaging-option-note
