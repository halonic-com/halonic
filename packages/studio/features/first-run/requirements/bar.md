# first-run.bar

- Status: active
- Since: unreleased
- Source: HAL-13433 (first-run build 5, build notes 2); HAL-13434 (build 6: Cancel run); HAL-22374 (gap G1 of the first-run flow check on HAL-22363); HAL-22600 (saying when Something wrong? appears, from HAL-22597); first-run-flow 2, 5 and 8b (HAL-7985); `shell.frame-strips`

While the first run (`first-run.state`) is on in the open folder, the First Run feature shall show the first-run bar under the top bar, on every page, as a region named "First run": at its left the strip `1 Demo · 2 Model · 3 Run · 4 Approve`, the steps before the current one with a tick and read as "done", the current one with the ring-and-dot and `aria-current="step"`, a failed run's Run step with a red cross and read as "failed", and the steps after it with an empty ring; at its right the step's ways out. At Demo the way out shall be **Skip, I'll explore**, which pauses the first run, after which the bar is gone. At Model the ways out shall be **Something wrong?**, which opens Check this computer, and **Set up later**, which pauses the first run at Model as **Skip, I'll explore** does at Demo, focus included. At Run, while the run is going, the ways out shall be **Something wrong?** once the run has been going 10 seconds (counted from when the bar in this window saw it going, so a window drawn again mid-run counts again), and **Cancel run** where the engine can cancel a run (`first-run.run`). When **Something wrong?** joins the bar 10 seconds into a run, the bar shall say once, politely through the window's announcer, "The run is taking a while. If something seems wrong, use the Something wrong button in the first-run bar.", and leave the focus where it is; it shall not say it again while **Something wrong?** stays in the bar (a later draw doesn't repeat it), nor where **Something wrong?** is there from the start. When the count starts over (the run goes on after Approve, or a window is drawn again mid-run), the bar says it again once the new count reaches 10 seconds. After a failed run, and at Approve, the way out shall be **Something wrong?**. After a run that ended without a win (cancelled, or its reply rejected) the bar shall show no way out: the guide card's **Run again** goes on. The bar shall draw nothing while the first run is off, paused, done (except while "You did it" shows, `first-run.bar-won`), or on in another folder.

## Examples

- Given the first run is on at Demo,
  when any page shows,
  then the bar reads "1 Demo 2 Model 3 Run 4 Approve", Demo is the current step, and **Skip, I'll explore** is at its right.
- Given a run of Support reply failed,
  when the bar shows,
  then Demo and Model are ticked, Run has a red cross and is read "3 Run, failed", and **Something wrong?** is at its right.
- Given the run has been going 10 seconds,
  when the bar shows,
  then **Something wrong?** is at its right, before **Cancel run**.
- Given the run has been going 9 seconds and the focus is on the run page,
  when it passes 10 seconds,
  then a screen reader hears "The run is taking a while. If something seems wrong, use the Something wrong button in the first-run bar." once, and the focus stays where it was.
- Given the run waits for you,
  when the bar shows,
  then Approve is the current step, with **Something wrong?** at its right.
- Given the Pick a model screen,
  when the person presses **Set up later**,
  then the bar is gone and the Inbox's setup item reads "Step 2 of 4 · Model".
- Given a folder that isn't the demo,
  when its pages show,
  then there is no bar.
