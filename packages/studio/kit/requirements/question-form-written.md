# kit.question-form-written

- Status: active
- Since: unreleased
- Source: HAL-20648 (Paperclip's "Other" and free-text answers, found for HAL-19002); plan approved by Liam on HAL-20735; the field's name and Submit's line for a blank field from the words and accessibility check HAL-21456 (HAL-21462); builds on kit.question-form and ports.agent-messaging-questions

When a question in the kit's `QuestionForm` has `allowOther` and no option marked `freeText`, the form shall offer an extra choice "Other" after its options, a radio for a `single` question and a checkbox for a `multiple` one. While the question's "Other" or an option marked `freeText` is picked, the form shall show a text field labelled "Your answer" under its choices, named "Your answer to ‹prompt›" for screen readers and marked required until the form is answered, and Submit shall be unavailable while that field is blank, described by "Write your answer to submit." when no required question lacks a pick and by "Answer each question to submit." otherwise. When the person presses Submit, that question's entry shall carry the written answer, trimmed, as `text`, with no option for "Other". A question that has `allowOther` and a `freeText` option, as Paperclip sends them, shall get no extra "Other": that option is its written-text choice. A question shall have at most one written-text choice picked: ticking a `freeText` option shall untick any other. When the form is given `answered` with the `text` of a question that takes a written answer, it shall show the text in a field that is unavailable and, when no `freeText` option is picked and the question has `allowOther`, its "Other" picked, or else its first `freeText` option; for a question that takes no written answer it shall show no "Other" and no field. `answerLabels` shall give an entry's written answer after its option labels.

## Examples

- Given a required single question that allows Other,
  when the person picks Other, writes "A fork of the app" and presses Submit,
  then `onSubmit` gets `[{ question: "repo", options: [], text: "A fork of the app" }]`; with the field blank, Submit is unavailable.
- Given a multiple question with `freeText` options "Tests, namely…" and "Something else…",
  when the person ticks Docs and "Something else…", then "Tests, namely…", writes "Load tests" and presses Submit,
  then "Something else…" is unticked and the entry is `{ question: "phase", options: ["docs", "tests"], text: "Load tests" }`.
- Given a single question that allows Other and has a `freeText` option labelled "Other",
  when it renders,
  then it shows one "Other"; answered with no option and the text "In the cloud", it shows that option picked and the text in the field.
- Given a question that takes no written answer, answered with `mono` and a text,
  when it renders,
  then it shows no "Other" and no field.
- Given the form answered with "A fork of the app" as repo's text,
  when it renders,
  then Other is picked and the field shows that text and is unavailable, and `answerLabels` gives "A fork of the app".
- Given the questions "Where does the code live?" and "Who reviews it?", both allowing Other,
  when the person picks Other for each,
  then the two fields are named "Your answer to Where does the code live?" and "Your answer to Who reviews it?", both show the label "Your answer", and both are marked required.
- Given a required question and an optional one with the `freeText` option "Tests, namely…",
  when the person ticks "Tests, namely…" and leaves its field blank,
  then Submit is described by "Answer each question to submit."; once the required question has a pick, by "Write your answer to submit."; once the field has text, Submit is available.
