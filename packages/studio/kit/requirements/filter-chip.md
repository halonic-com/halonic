# kit.filter-chip

- Status: active
- Since: unreleased
- Source: HAL-21877, from the design check of the Inbox against the list-column recipes (HAL-21867); the new design's chip (HAL-20675); base component specs 15.7 and 23 A11

The kit's `FilterChip` shall be one chip of a filter row as `FilterChips` draws it (`kit.filter-chips`), for a row a feature lays out itself: a button that is a full-radius pill 32px high, with a 48px hit area on a phone or a touch screen, its words in `text-body` at weight 600 and ending in an ellipsis at 160px, with the standard focus ring. The chip shall be named by its words, or by its `name` when it has one. When the user presses the chip, it shall call `onClick`. Given `pressed`, the chip shall be a toggle button with `aria-pressed`: off, it shall have no fill, a `border` edge and `fg-muted` text, filled `surface-subtle` on hover or press; on, it shall be `accent-soft` with no visible edge (in its own colour when the user asks for more contrast) and `accent-text`. Without `pressed`, the chip shall have the off look and no `aria-pressed`. Given `menu`, the chip shall take the Menu's trigger props, so that a press opens that menu. Where the chip has a `leading` mark, it shall show the mark before its words in a 12px box, hidden from screen readers. Where the chip has a `trailing` icon, it shall show the icon after its words at 12px, 8px in, hidden from screen readers. While the chip is on, it shall show the 12px check first, 8px in, unless it has a trailing icon, so that on and off differ in shape as well as colour either way. Where the chip has a `count`, it shall show the count after its words as `kit.filter-chip-count` says for a one-of chip. Where the chip has both a `name` and a `count`, it shall be named by its `name`, then the count's name. The chip shall keep its width in a row that doesn't wrap; given `narrows`, it may get narrower than its words, which then end in the ellipsis sooner.

## Examples

- Given a chip "acme" with `pressed` false,
  when it renders,
  then it is a button named "acme" with `aria-pressed="false"`, a `border` edge, `fg-muted` text and no check.
- Given a chip "All" with `pressed` true, the name "All projects" and the count 7 named "7 waiting",
  when it renders,
  then it is named "All projects, 7 waiting", shows the check, "All" and an accent count chip with 7, on `accent-soft`.
- Given a chip "acme" with `pressed` true, a leading dot and a trailing ×,
  when it renders,
  then it shows the dot, "acme" and the ×, and no check.
- Given a chip "+2" named "2 more projects" with a Menu's trigger props and no `pressed`,
  when the user presses it,
  then the menu opens, and the chip has the off look and no `aria-pressed`.
- Given a chip "acme" that's off,
  when the user presses it,
  then `onClick` is called once.
- Given a chip with `narrows`,
  when it renders,
  then it may shrink in its row; without `narrows` it keeps its width.
