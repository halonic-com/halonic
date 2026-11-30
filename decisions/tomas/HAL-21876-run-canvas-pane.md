# Decision: the run page leaves the Runs pane where a run shows on its workflow's canvas

- Approval: Liam approves this note by signing it
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:xtlFONdj7/e8cuSmJ9ncz/TL9PkEZTT+enY+IfQMdhqzK4c4IHHVIyPGJREAj3Vmy20ClmvmEWtnuoZQQyciCw==
- Task: HAL-21876

`runs.run-page` no longer puts the run page in the Runs page's content pane where
`runs.run-canvas` shows the run on its workflow's canvas, because the board's option A for Runs
(HAL-20742) shows an open run there on the canvas, and both requirements can't hold for that pane.

## Covers

- runs.run-page

## What changes

`runs.run-page` says where the run page shows: in the active tab, or in the Runs page's content
pane where `runs.list-column` puts it there. It now adds "and `runs.run-canvas` doesn't show it on
its workflow's canvas". Nothing else in it changes.

So beside the list on a desktop, where the Workflows feature gives the run canvas, the run shows as
`runs.run-canvas` says (added in this pull request): the content-pane header, the needs-you strip
or the run page's banner, the canvas and the docked Every step and Details. The run-view
requirements that give "the run page" the receipt, what the agent says and the waiting line keep
holding for the run page, so those stay on a run's own tab, in one pane and on a phone.

## Why

The board picked option A for Runs on HAL-20742: the table at rest, the canvas for a run
(`SCREENS.md` final, section 2 "A run open"). Its design has no place for the receipt, the agent's
words or the waiting line. With the old sentence, `runs.run-page` and `runs.run-canvas` both claim
the same pane, and both can't hold (Nora's review of #7212).

What the canvas keeps from the run page, so nothing a person relies on goes:

- the `h1` "Run" and the short id, for screen readers only, which also takes focus when a status
  change takes the focused control (`runs.run-view.status-announcements`);
- the catch-up line under the header, which says why a routine's run started late;
- the loading, can't-load and not-here states, the refresh failure line, the damaged-log banner,
  the banners and Run again.

## What doesn't change

No test is weakened or removed. The run page in a tab, in one pane, on a phone and in a window
without the Workflows feature is as before, and its tests still run on it.
