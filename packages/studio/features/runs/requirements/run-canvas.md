# runs.run-canvas

- Status: active
- Since: unreleased
- Source: HAL-21876 (part 2 of HAL-20989, from Noah's design check HAL-21867); the board's option A for Runs on HAL-20742, `SCREENS.md` (final) section 2 "A run open"; the seam OK'd on HAL-20997 and HAL-21922, the split agreed on HAL-21923

While the Runs page's content pane shows a run of the open workspace beside the list, on a desktop, and the Workflows feature gives the run canvas (`workflows.canvas.run-canvas`), the Runs feature shall show the run on its workflow's canvas: the content-pane header over a hairline, with what ran on its 40px tile, "Run <number> · <started> · updates live" (or how long it took), the run's status chip, **Run again** outlined with its icon where the run page offers it in its header, and the close button of `runs.list-column`; then, while the run waits on the person, a strip across the pane in the warning tone with a round pause mark, the run page's sentence and **Review in Inbox** as a filled button, and otherwise the run page's banner; then the canvas beside a 360px docked card. The page's `h1`, for screen readers only, shall be the run page's "Run" and short id, and a routine's catch-up run shall have the run page's catch-up line under the header. **Review in Inbox** in the strip shall be described by the strip's sentence. The docked card shall be headed Every step and list the run's steps with **Show the run log** as a text button, then a hairline, then Details; it shall not take focus when it shows, so opening a run, a run that shows after loading and a closed step panel leave focus where it was. When the person picks a step in Every step, its events shall open in the step panel in the card's place, filling its column, and the step shall be picked on the canvas; when the person picks a step's card on the canvas, its events shall open the same way. When the person closes the step panel, focus shall go back to the row or the canvas card that opened it. When a status change takes the focused control, focus shall move to the `h1` (`runs.run-view.status-announcements`). Where the Workflows feature gives no run canvas, in a run's own tab, while the Studio shows one pane at a time, and while the content pane is narrower than 720px (where the canvas would be narrower than the card), the run shall show on the run page as before.

## Examples

- Given a window 1440px wide and Support reply's run 01jd8q waiting for an approval,
  when the person opens it beside the list,
  then the header reads "Support reply", "Run 01jd8q · today 10:40 · updates live" and Needs you, a strip says the approval's sentence with **Review in Inbox**, the canvas shows the run, and the card at the right has Every step and Details.
- Given the run open on its canvas,
  when the person picks Draft reply's card on the canvas,
  then Draft reply's events open in the step panel at the right.
- Given a window without the Workflows feature,
  when the person opens a run beside the list,
  then it shows on the run page.
- Given a window 1024px wide, whose content pane beside the list is narrower than 720px,
  when the person opens a run beside the list,
  then it shows on the run page.
- Given a narrow window,
  when the person opens a run,
  then it shows on the run page with **Back to Runs**.
