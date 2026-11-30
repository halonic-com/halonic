# workflows.canvas.run-canvas

- Status: active
- Since: unreleased
- Source: HAL-21876 (part 2 of HAL-20989); the board's option A for Runs on HAL-20742, `SCREENS.md` section 2 "A run open"; the seam OK'd on HAL-20997 and HAL-21922

When Runs asks for an open run's canvas (`RunCanvasService`), the workflows feature shall draw the run's workflow on its canvas, read-only, with no toolbar: the arrows the run went along in `accent`, a status dot on each step the run reached, the point of light on the step the run is in while it is going, and the step it failed in ringed with its **Failed** chip. When the workflow changes, the canvas shall draw it again. A step picked in Runs shall be picked on the canvas, and picking a step's card on the canvas shall tell Runs. While the workflow is being read, the canvas shall say it is loading; when it can't be read, it shall say "Couldn't load this workflow" with why and **Try again**.

## Examples

- Given Support reply's run 01jd8q is in Draft reply,
  when Runs opens it,
  then the canvas shows Read message done and Draft reply running with the point of light on it, and no Step, Wait or Auto layout.
- Given the run failed in Draft reply,
  when Runs opens it,
  then Draft reply is ringed with Failed and no point of light shows.
- Given Support reply's file can't be read,
  when Runs opens a run of it,
  then the canvas says "Couldn't load this workflow", why, and Try again.
