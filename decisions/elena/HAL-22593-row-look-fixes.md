# Decision: a hovered plain row is filled fainter than the open row

- Task: HAL-22593
- Approval: Noah's look check of 0.2.1 on HAL-22563, finding 2, routed by Liam on HAL-22593
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:JlvdGjfLzHNzmF9CTC2w74dJwey1c3nVE3EmuXpJTNFFnGqBcxPbov/9OLPpdzQTYN+rqDb5z5wC8Zs2y0ZzDg==

## What changes

A `PlainRow` (the Messenger's chats) was filled `surface-muted` both while hovered and while open,
so with the pointer on a neighbour of the open chat two rows looked open. A hovered, pressed or
focused-with-action row is now filled `surface-subtle`, the token meant for row hover and the one
the kit's `ListRow` uses; the open row keeps `surface-muted`, also under the pointer.

Because a hovered row is no longer `surface-muted`, it no longer marks a muted fill
(`data-hover-fill`, `data-focus-fill`), so an Avatar's tile on it keeps its own `surface-muted`,
which stands out on the fainter fill. The open row still marks `data-fill="muted"`.

- `kit.plain-list`: the hover background is subtle, the current row's muted, a step stronger; one
  example added.
- `kit.avatar-on-row-fill`: a `PlainRow` is filled muted only while current; the example for a
  focused `PlainRow` with an action now says it is filled `surface-subtle` and marks no muted fill.
- `messenger.read-marks`: with a coarse pointer, a row shows neither "Mark as read" nor "Mark as
  unread" and keeps its time (`messenger.touch-and-narrow`, fix 5 of the look check).
- `messenger.conversations`: the chat header shows only the agent's activity while the line under
  its name is under 90 px wide, as on a phone (`messenger.touch-and-narrow`, fix 4 and Noah's
  design check on HAL-22614).

The kit's tests change to match: the class names they check, and a hovered `PlainRow` that marks no
muted fill. No test was skipped or removed, and each still checks the fill the requirement names.
The two Messenger requirements' tests are unchanged; the new cases are tested under
`messenger.touch-and-narrow`.

## Why

Only the open row should look open. `surface-subtle` is documented as the row hover fill, and the
kit's other rows already use it. A touch screen has no hover, so a row action only ever showed on
the row that kept focus, in the time's place; the chat's ··· menu keeps Mark as unread. On a
phone the agent's state is the part of the header line that changes, so it keeps its room.

## Covers

- kit.plain-list
- kit.avatar-on-row-fill
- messenger.read-marks
- messenger.conversations
