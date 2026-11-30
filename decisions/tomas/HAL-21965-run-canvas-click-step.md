# Decision: the Runs list column's click step checks the run on its canvas

- Task: HAL-21965
- Approval: Liam (CTO) signs it. Follow-ups from Nora's reviews of #7212, #7227, #7292 and #7295 (HAL-21876, HAL-22136, HAL-22134); no board card.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:rTmNMk91zRvEJXrJ9DlldGnXbNWIGd+cHMvMxit0Hq3BjkwVSZoSSIzVnuc5sYrPDA3IrieAg24NnGrjfIraBA==

## What changes

`studio-click-test.runs-list-column` goes further once the first run shows in the content pane.
It checks that the run is on its workflow's canvas (`runs.run-canvas`): the pane has an `aside`
headed Every step, else `RUN_NOT_ON_CANVAS`. The canvas is lazy and Every step's marks come with
the run's log, so it then reads the canvas every 2 seconds, for up to 30, until it has arrows,
dots and marks, and judges the last read:

- the docked card's two headings are alike in capitals, and Every step's line is 1px wide from
  the first mark to the last (`runs.run-canvas-looks`);
- the path taken is 2 wide and every other arrow 1.5, and each status dot is 18 : 200 of its card,
  centred on its top-right corner (`workflows.canvas.run-look`);
- Every step draws at least one step mark, so its line is never left unread.

Each check has its own fail code. The step now needs the wait card's step, so a change to the
Workflows canvas alone still gives it a run to open. Its earlier checks and fail codes stay as they were.

The new `studio-click-test.run-canvas-failed` step comes after the Changes steps. While Support
reply's and Weekly report's runs are both today, it reads that the runs table's rows have no sides
and that two runs of one day are parted by a 1px line (`runs.runs-table-rows`); a table with no
such pair passes with a note saying so. It then opens the run that the notice bell's step made
fail, and reads its "Run failed" strip: as wide as the header, from its left edge, and at least
48px high. At 1024 wide it reads that the run shows on the run
page instead (`runs.run-canvas`'s narrow-pane clause).

No test is weakened or skipped. The runs table's tests move with its check from
`runs-list-column` to `run-canvas-failed`, because at `runs-list-column` the workspace has one run,
so no line between two runs could be read there; `runs-list-column`'s tests are fewer for that.
The run look's dot test now checks the whole fill as one string instead of two of its classes, so
`workflows.canvas.run-look`'s tests make one expect fewer while checking more: dropping the tint
or letting it fade to clear now fails. A Flow test, which names no requirement, pins that a
docked card's step stays selected on coming back to Flow.

## Why

Nora asked for these checks in her reviews, so that a machine checks every size the installed
app can measure. Only how the looks feel still needs a person.

## Covers

- studio-click-test.runs-list-column
- workflows.canvas.run-look
