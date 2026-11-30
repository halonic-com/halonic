# runs.run-canvas-looks

- Status: active
- Since: unreleased
- Source: HAL-22134, from Noah's design check HAL-21867 (points 5 and 6); design HAL-20742, `SCREENS.md` (final) section 2, picture `runs-a-canvas`

While the Runs page's content pane shows a run on its canvas (`runs.run-canvas`), the docked card shall head Every step and Details alike, in the small capitals of a label, with no header row above Every step. The docked card's Every step shall draw no rule between its steps, and a 1px line shall join the steps' marks from the first step's mark to the last step's mark. When the run page's banner for the run is a failed one, other than the sandbox check's banner for a run it refused, the pane shall show it as a strip across the pane under the header, edge to edge, at least 48px high, with a hairline under it, in the danger tone's soft fill, with the 20px round × of a failed step in the danger colour, the banner's words, and the banner's buttons with their words of today, such as **Run again** and **Copy details**, at its right, each button described by the strip's words.

## Examples

- Given a run with three steps open on its canvas,
  when the docked card shows,
  then "Every step" and "Details" are both label headings, and a line runs from the first step's mark to the third's, with no rule between the steps.
- Given a run that failed because its model couldn't be reached,
  when the person opens it on its canvas,
  then a rose strip spans the pane under the header with the × mark, the sentence, **Run again** and **Copy details**.
- Given a run the sandbox stopped because a step was refused a site,
  when the person opens it on its canvas,
  then its banner is the same strip, with **See the step**.
