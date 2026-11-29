# studio-click-test.written-answer-card-step

- Status: active
- Since: unreleased
- Source: HAL-21401 (the routine review of HAL-20648's second pull request asked for a click-test step for `kit.question-form-written`)

The click test shall check a question card answered in writing as a card step (`studio-click-test.card-steps`), right before the one-question card step. Its card shall ask one required single-select question the way Paperclip asks for a custom answer: `allowOther: true`, an option "The office", and Paperclip's own free-text option `paperclip_custom_answer`, labelled "Other". On each surface the step shall wait for a radio named "Other" in the question, and fail the surface as `NO_OTHER` when none shows. The question shall offer two radios, one of them named "Other", or the surface shall fail as `WRONG_CHOICES`, noting how many it offers. The step shall then pick "Other" and wait for the field labelled "Your answer", failing the surface as `NO_ANSWER_FIELD` when it never shows. While that field is still blank, it shall wait for the line "Write your answer to submit." on the page, failing the surface as `NO_WRITE_HINT` when it never shows. It shall write the surface's own answer in that field and press Submit, then read the copy back through the test Paperclip's API and pass when the copy is `answered` and its answer to the question holds the written text as `otherText`, whatever options Paperclip lists with it.

## Examples

- Given a card whose copies each show "The office" and one "Other", whose "Other" opens "Your answer",
  when the step runs,
  then it writes "Click test: the Acme rooftop." in the Inbox and "Click test: the Acme canteen." in the Messenger, and passes once Paperclip has each as `otherText`.
- Given an Inbox copy that shows "Other" twice, three radios in all,
  then the step fails as `WRONG_CHOICES`, noting "Inbox: The question offers 3 choices, 2 of them "Other", not 2 and 1.", and still answers the Messenger copy.
- Given a Messenger copy with three radios, one of them "Other",
  then the step fails as `WRONG_CHOICES`, noting "Messenger:".
- Given an Inbox copy with no "Other",
  then the step fails as `NO_OTHER`, noting "Inbox:" and the screen's last words.
- Given an Inbox copy whose "Other" opens no field,
  then the step fails as `NO_ANSWER_FIELD` and writes nothing there.
- Given an Inbox copy whose "Other" opens "Your answer" without the line "Write your answer to submit.",
  then the step fails as `NO_WRITE_HINT`, noting "Inbox:" and the screen's last words, and writes nothing there.
- Given a Messenger answer that Paperclip records with the option and no text,
  then the step fails as `WRONG_ANSWER`, noting "Messenger:" and what Paperclip has.
