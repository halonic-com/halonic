# Decision: the "isn't in this channel" note sits inside the `@` picker

- Approval: Liam approved the plan on HAL-19427 (an optional `note` on the kit's picker, the Messenger change and this requirement change, in one PR); Liam signs this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:TC1G0juhGZncSQt9OKa5ehN1EESV4lOpHHx0b8wCNckHZg2/0yFTfZLpTHP7OZKP/jnSuJ5Z1zRC7zMK10JkCw==
- Task: HAL-19427

## What changes

`messenger.channel-picker-add` goes back to wording row k10c (HAL-17514): "Writer isn't in this
channel." with **Add Writer**, and "Only members can be named here." show inside the `@` picker,
in place of its rows, instead of above the box with the picker hidden. Esc now closes the note
with the picker. The strings don't change.

`kit.chat-composer-picker` gains one promise and one example: a picker open with no rows shows its
`note` in its frame, in place of its label, in a polite status, and Esc still calls `onClose`.
Every existing promise and example stays.

In `src/ui/channel-rows.test.tsx`, two checks change with the requirement: the note is now found
inside `[data-chat-picker]` (it was checked to have no picker), and the note is read out by the
picker's own status rather than by the Messenger's `say` line, so the test checks that status
holds the note. The Messenger no longer says it a second time. A new test checks that Esc closes
the note.

## Why

#6402 put the note above the box only because the kit's picker had no place for a note
(HAL-19415). Sofia's design and the k10c row have it inside the picker.

## Covers

- messenger.channel-picker-add
- kit.chat-composer-picker
