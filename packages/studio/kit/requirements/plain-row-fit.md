# kit.plain-row-fit

- Status: active
- Since: unreleased
- Source: HAL-21625 (Noah's look check of #7000: Changes' icon rows wrap their meta line); the board's correction on HAL-10 (26 Nov): the Inbox's and the Messenger's sidebar rows are exactly their height, padding included, 72px since the new design (HAL-20675); Noah's decision on HAL-20018 (option B, the wait kept whole); built on `kit.plain-row-size`

Where a `List` is `plain`, so its rows with an avatar are a sidebar's 72px rows (`kit.plain-row-size`), such a row with `wrapTitle` shall show its title on at most two 20px lines and then cut it with an ellipsis, and its meta line shall stay on one line, with `wrapMeta` too, so its text takes at most 60px and the row stays 72px high. A plain row without an avatar, which grows from 56px (`kit.plain-row-size`), shall wrap its meta line with `wrapMeta` as `kit.list-wrap-meta` says. A one-line title shall stay centred beside the row's picture. Screen readers shall still hear the whole title and the whole meta line. A `List` that isn't `plain` shall keep wrapping as `kit.list-wrap-title` and `kit.list-wrap-meta` say.

## Examples

- Given a plain List with a row "Approve the refund for the Acme order from last week" with an avatar, `wrapTitle` and `wrapMeta`,
  when it renders,
  then its title is clamped to two 20px lines, its meta line is cut on one line, and the row keeps its 72px with 6px above and below.
- Given a List that isn't plain, with the same row,
  when it renders,
  then its title wraps onto as many lines as it needs and its meta line onto two.
- Given a plain List with an icon row "Triage" with `wrapMeta` and the meta line "Agent · Instructions edited: 1 sentence changed",
  when it renders in a narrow column,
  then its meta line takes up to two lines, then is cut, and the row grows from 56px to hold it.
