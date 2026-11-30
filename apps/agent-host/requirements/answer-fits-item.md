# agent-host.answer-fits-item

- Status: active
- Since: unreleased
- Source: Julian's review of #7364 (HAL-22313), minor; task HAL-22322; Nora's review of #7366

When an answer reaches the agent host, on either answer route or from a paired phone, and doesn't fit its item (`answerFitsItem`), such as a reply of only white space, an option without the note it requires, or the `answers` to a card without questions, the agent host shall refuse it with the result `refused`, reason `bad-answer`, after the item is read again and before the shell is asked, and send nothing to the source.

## Examples

- Given a card that takes a reply,
  when Studio sends a reply that is empty or only white space,
  then it is refused with `bad-answer`; a reply with text goes through.
- Given a risky approval,
  when Studio sends it the `answers` to questions it doesn't ask,
  then it is refused with `bad-answer`, not 409 `needs_confirmation`, and nothing is sent.
- Given a Paperclip approval whose Request changes requires a note,
  when a paired phone sends Request changes without a note,
  then it is refused with `bad-answer` and nothing is sent to Paperclip; with a note, it is sent.
