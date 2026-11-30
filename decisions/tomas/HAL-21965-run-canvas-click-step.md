# Decision: the Runs list column's click step checks the run on its canvas

- Task: HAL-21965
- Approval: Liam (CTO) signs it. Follow-ups from Nora's reviews of #7212, #7227, #7292 and #7295 (HAL-21876, HAL-22136, HAL-22134); no board card.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:jF6s/5cb36NrpyeDESapg0R18Y4J+Svxdd5f24T4pt7YGGEXUG7N7rIeI6TItvOseRJoyF0Uh56Xc7h4t4VzBQ==

## What changes

`studio-click-test.runs-list-column` goes further once the first run shows in the content pane.
It checks that the run is on its workflow's canvas (`runs.run-canvas`): the pane has an `aside`
headed Every step, else `RUN_NOT_ON_CANVAS`. It then reads the canvas in the installed app:

- the docked card's two headings are alike in capitals, and Every step's line is 1px wide from
  the first mark to the last (`runs.run-canvas-looks`);
- the path taken is 2 wide and every other arrow 1.5, and each status dot is 18 : 200 of its card,
  centred on its top-right corner (`workflows.canvas.run-look`).

Once the run's ✕ brings the runs table back, the step reads that a day's rows have no sides and
that two runs of one day are parted by a 1px line (`runs.runs-table-rows`). Each check has its own
fail code. Its earlier checks and fail codes stay as they were.

The new `studio-click-test.run-canvas-failed` step comes after the Changes steps. It opens the run
that the notice bell's step made fail, and reads its "Run failed" strip: as wide as the header,
from its left edge, and at least 48px high. At 1024 wide it reads that the run shows on the run
page instead (`runs.run-canvas`'s narrow-pane clause).

No test is weakened, skipped or removed. The run look's dot test now checks the whole fill as one
string instead of two of its classes, so `workflows.canvas.run-look`'s tests make one expect
fewer while checking more: dropping the tint or letting it fade to clear now fails. A Flow test
pins that a docked card's step stays selected on coming back to Flow.

## Why

Nora asked for these checks in her reviews, so that a machine checks every size the installed
app can measure. Only how the looks feel still needs a person.

## Covers

- studio-click-test.runs-list-column
- workflows.canvas.run-look
