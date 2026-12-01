# Decision: the first-run bar's 10-second line names the button as a button

- Approval: Sofia's words and accessibility check of the Studio PRs merged on 1 Dec (HAL-22674) asked for this wording on HAL-22677, a team decision with no board card; the package owner's lead (Liam) approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:TECQzNMOjcuGyyjtUQJtaV33dGr5+9zuePnyPcWu1piwoZnFP/wPG+2OzCw/3Q1HWr2wAppRX9SWbqNNxLS3Bw==
- Task: HAL-22677

## What changes

`first-run.bar`: when **Something wrong?** joins the bar 10 seconds into a run, the announcer says
"The run is taking a while. If something seems wrong, use the Something wrong button in the
first-run bar." instead of "The run is taking a while. Something wrong? is in the first-run bar."
The requirement's text and its example change only in that quoted sentence; when it is said, how
often and where the focus stays are unchanged. No example was removed or weakened.

## Why

A screen reader spoke the old line as a broken sentence, with a question in the middle, and it
didn't say that Something wrong is a button the person can use.

## Covers

- first-run.bar
