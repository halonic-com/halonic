# kit.question-form-note

- Status: active
- Since: unreleased
- Source: HAL-20649 (found for HAL-19002: no item of a verdict card could be rejected); plan approved by Liam; builds on kit.question-form and kit.question-form-written

While an option marked `noteRequired` is picked in the kit's `QuestionForm`, the form shall show a text field under that question's choices, labelled with the option's `noteLabel` and named "‹noteLabel› ‹prompt›" for screen readers, or labelled "Your answer" and named "Your answer to ‹prompt›" when the option has no `noteLabel`, and marked required until the form is answered. While that field is blank, Submit shall be unavailable, described by "Write your answer to submit." when no required question lacks a pick and by "Answer each question to submit." otherwise. When the person presses Submit, that question's entry shall carry the note, trimmed, as `text`. When the person's pick changes which option that needs a note is picked, or leaves none picked, the kit shall drop what was written, so a note is never sent with, nor shown for, another option. A question shall have at most one written-text choice picked, an option that needs a note counting as one. When the form is given `answered` with a picked option that needs a note, it shall show the entry's `text` in that field, unavailable.

## Examples

- Given a verdict question with Approve, Reject and Defer, Reject needing a note labelled "Why are you rejecting this?",
  when the person picks Reject,
  then the field "Why are you rejecting this?" shows, marked required, and Submit is unavailable, described by "Write your answer to submit.", until it holds text that isn't blank.
- Given that question,
  when the person picks Reject, writes "Add the install step" and presses Submit,
  then `onSubmit` gets `[{ question: "intro", options: ["reject"], text: "Add the install step" }]`.
- Given that question with Reject picked and a note written, and Defer needing a note too,
  when the person picks Defer,
  then the field is empty; when they pick Approve and press Submit, `onSubmit` gets no `text`, and picking Reject again shows an empty field.
- Given the questions "Intro page" and "Pricing page", with Reject picked for the first and a Defer that needs a note with no label picked for the second,
  when the form renders,
  then the first field is labelled "Why are you rejecting this?" and named "Why are you rejecting this? Intro page", and the second is labelled "Your answer" and named "Your answer to Pricing page".
- Given a multiple question with Docs, the `freeText` option "Tests, namely…" and "Cut scope", which needs a note labelled "What is cut?",
  when the person ticks Docs and "Tests, namely…", writes "Load tests", then ticks "Cut scope",
  then "Tests, namely…" is unticked and the one field, labelled "What is cut?", is empty; with "The export" written, the entry is `{ question: "phase", options: ["docs", "cut"], text: "The export" }`.
- Given the form answered with Reject and the text "Add the install step",
  when it renders,
  then Reject is picked and the field shows that text and is unavailable.
