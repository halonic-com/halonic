# kit.avatar-on-row-fill

- Status: active
- Since: unreleased
- Source: Noah's design check on HAL-19747 (26 Nov), a nit: a picture's tile and a plain row's hover and current fill are both `surface-muted`, so the tile's circle vanished on those rows; built on HAL-19751, with Nora's review of #6668 (the focused row, the `on-muted:` rule); Nora's review of #6686 (a plain List row's keyboard focus), built on HAL-19492; HAL-22137 (the current row of every List has the muted fill); HAL-22593 (a hovered `PlainRow` is filled `surface-subtle`)

While a `PlainRow`, a `plain` List row or another List's current row is filled `surface-muted`, an `Avatar`'s neutral tile inside it, with initials or behind a picture, shall be filled `surface` instead, so its circle stays visible. A `PlainRow` is filled only while current (hovered or pressed, or with focus inside when it has an action, it is filled `surface-subtle`, which the tile stands out on); a `plain` List row while hovered or pressed, while keyboard focus is inside it, and while selected or current, but never while unavailable or inert; a row of any other List only while it is the current row and not picked. Each row shall mark that fill with `data-fill`, `data-hover-fill`, `data-focus-fill` or, for a fill that follows keyboard focus only, `data-focus-visible-fill` set to `muted`, and the tile shall step up with the kit's `on-muted:` variant. Elsewhere the tile shall stay `surface-muted`.

## Examples

- Given a `PlainRow` with a picture, current,
  when it renders,
  then the row sets `data-fill="muted"` and the picture's tile takes `surface` there.
- Given a `PlainRow` with an action, not current,
  when it is hovered or focus is inside it,
  then the row is filled `surface-subtle`, marks no muted fill, and its tile stays `surface-muted`.
- Given a `plain` List row with an Avatar, at rest,
  when it is hovered,
  then the row is filled `surface-muted` and the Avatar's tile `surface` (`data-hover-fill="muted"`).
- Given a `plain` List row with an Avatar, at rest,
  when it has keyboard focus,
  then the row is filled `surface-muted` and the Avatar's tile `surface` (`data-focus-visible-fill="muted"`), while a click's focus fills neither.
- Given a `plain` List row that is unavailable,
  when it is hovered,
  then neither the row's fill nor its tile changes.
- Given an Avatar in a bordered List row,
  when the row is hovered,
  then its tile stays `surface-muted`.
- Given an Avatar in a bordered List's current row,
  when it renders,
  then the row is filled `surface-muted` and sets `data-fill="muted"`, and the Avatar's tile takes `surface`.
