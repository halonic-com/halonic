# kit.card-head-wrap

- Status: draft
- Since: unreleased
- Source: HAL-22250 (Noah's design check of cloud#301 on HAL-22249); board 6's phone frames (HAL-13521)

While a Card's name (its `title` or `label`) and its `actions` fit on one row of the header, the kit shall draw them on that row, the name on the left and the actions at the right end. When they don't fit on one row, the kit shall draw the name on the first row at the header's full width and the actions on a second row under it, left-aligned and 4px below the name. The name shall wrap onto more lines only when it alone is wider than the header. When the header has no name, its actions shall stay on the right.

## Examples

- Given a Card titled "When a customer leaves" with the note "Owners can change these" as its actions, in a window 390px wide,
  when it is laid out,
  then "When a customer leaves" is on one line and the note starts under it, at the title's left edge, 4px below.
- Given the same Card in a window 1440px wide,
  when it is laid out,
  then the title and the note share one row, the note at the header's right end.
- Given a Card titled "Payment account" with the note "Only owners can change this" in a window 360px wide,
  when it is laid out,
  then the note starts under the title too. In a window 390px wide the pair is within a few pixels of fitting, so a browser that draws the words narrower keeps them on one row, the title still on one line.
- Given a Card titled "Team" with the note "Acme" in a window 390px wide,
  when it is laid out,
  then both share one row, since they fit.
- Given a Card whose title alone is wider than the card,
  when it is laid out,
  then the title wraps onto more lines and its actions start under it.
