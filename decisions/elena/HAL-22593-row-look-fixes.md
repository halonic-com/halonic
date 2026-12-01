# Decision: a hovered plain row is filled lighter than the open row

- Task: HAL-22593
- Approval: Noah's look check of 0.2.1 on HAL-22563, finding 2, routed by Liam on HAL-22593
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:1lDHL9ZPF3hELLoIyvvQsIMNxfJG0VoQcfaEgEwE7EhSu51jhva/hMtay/XkpdUPDt3T0357EOUSpGO2+sTcCQ==

## What changes

A `PlainRow` (the Messenger's chats) was filled `surface-muted` both while hovered and while open,
so with the pointer on a neighbour of the open chat two rows looked open. A hovered, pressed or
focused-with-action row is now filled `surface-subtle`, the token meant for row hover and the one
the kit's `ListRow` uses; the open row keeps `surface-muted`, also under the pointer.

Because a hovered row is no longer `surface-muted`, it no longer marks a muted fill
(`data-hover-fill`, `data-focus-fill`), so an Avatar's tile on it keeps its own `surface-muted`,
which stands out on the lighter fill. The open row still marks `data-fill="muted"`.

- `kit.plain-list`: the hover background is subtle, the current row's muted; one example added.
- `kit.avatar-on-row-fill`: a `PlainRow` is filled muted only while current; the example for a
  focused `PlainRow` with an action now says it is filled `surface-subtle` and marks no muted fill.

Their tests change to match: the class names they check, and a hovered `PlainRow` that marks no
muted fill. No test was skipped or removed, and each still checks the fill the requirement names.

## Why

Only the open row should look open. `surface-subtle` is documented as the row hover fill, and the
kit's other rows already use it.

## Covers

- kit.plain-list
- kit.avatar-on-row-fill
