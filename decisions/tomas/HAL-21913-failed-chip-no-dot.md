# Decision: no dot on a failed run's chip in the runs table, through a kit option

- Task: HAL-21913
- Approval: Liam (CTO) signs it. Noah, the kit's owner, chose the option on HAL-21913; Liam
  OK'd the kit plan on HAL-21921. A design-check fix (HAL-21867, item 5) to the approved design
  HAL-20742; no board card.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:mQTyyD0VIpB9aVNKRcJcfsgiDsOEawtg5IuZntdcup9h1q7yWTjqx0YLOzqwkDa86xbwOpr3xgOMKd/nCEV3Bg==

## What changes

`kit.list-columns`: a row's `error` may say `dot: false`, and its `danger` chip is then drawn
without its dot, side by side and stacked. Left out, the chip keeps its dot, so every other List
looks as before. One example is added for it.

`runs.runs-table`: a failed run's chip has no dot. The dot is only on a run that is running or
needs someone. The failed-run example now says its Failed chip has no dot.

`kit.icon-tile`: one sentence for the new `round` option, a round tile the same size and colours.
Without it the tile keeps its 8px radius. The runs table's header uses it in place of its own
round tile, which looks the same.

No test is skipped or removed. One assertion is turned round on purpose: the runs table's
failed-row test used to expect the dot and now expects none, plus the Failed word on the chip.
The runs table's round-tile test finds the tile by its place in the header, since the kit's tile
has no `data-part`, and checks the same classes. Tests are added for an error chip with and
without its dot in both layouts and in a List without columns, for the round `IconTile`, and for
the phone page while a run can't load.

## Why

A dot means live: Running, Needs you. A failed run is over, and the open run's own header already
draws "Failed" without a dot, so the table and the run it opens disagreed (Noah's design check,
HAL-21867, item 5). The chip's word still says the state, so it doesn't rest on colour.

## Covers

- kit.list-columns
- kit.icon-tile
- runs.runs-table
