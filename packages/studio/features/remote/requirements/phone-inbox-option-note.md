# remote.phone-inbox-option-note

- Status: draft
- Since: unreleased
- Source: HAL-22342, follow-up to HAL-22322 (the agent host refuses an answer that doesn't fit its item)

While the phone's Inbox card has no note field for its options, the phone shall leave out of an opened card every option with `noteRequired`, so such an option is never sent without its note and refused, as the Messenger's chat does (`messenger.option-note`). It shall offer every other option, including one whose note is optional, as before. When it leaves an option out, the card shall say so under its options, naming the computer the phone is paired with: "Request changes needs a note: choose it on <computer>.", or for several, "Reject and Request changes need a note: choose them on <computer>.".

## Examples

- Given a card with Approve, Reject and Request changes, where Request changes needs a note,
  when the person opens it on the phone,
  then it offers Approve and Reject only and says "Request changes needs a note: choose it on Work laptop.".
- Given a card whose options need no note,
  when the person opens it,
  then it offers them all and says nothing about notes.
