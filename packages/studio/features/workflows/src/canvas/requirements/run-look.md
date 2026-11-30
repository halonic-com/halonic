# workflows.canvas.run-look

- Status: draft
- Since: unreleased
- Source: HAL-22136, from the design check HAL-21867 of Runs; HAL-20742 `SCREENS.md` section 2, the table under "Canvas"

When Runs shows an open run on its canvas (`workflows.canvas.run-canvas`), the workflows feature shall draw the arrows the run went along 2 px wide in `accent` and every other arrow 1.5 px in `border-control`; give the card of the step the run is in a border in its status colour, whatever its state; draw each status dot 18 px wide, centred on its card's top-right corner, with a 2 px ring in the canvas's ground colour, its state's mark and an opaque `surface` ground under a soft fill, laid over the point of light so the light glows round it and never shows through; and draw the title of each step the run did not reach in `fg-subtle`, with no dot. The Workflows editor's canvas shall keep its own look.

## Examples

- Given Refund batch's run waiting in Approve after List the exceptions,
  when Runs opens it,
  then the arrow from List the exceptions to Approve is 2 px in accent, the arrow on from Approve is 1.5 px in border-control, Approve has a violet border and an 18 px violet dot with ‖ at its corner, and Pay out has a subtle title and no dot.
- Given the same run shown in the Workflows editor,
  then its arrows, dots and titles look as they did before.
