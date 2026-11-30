# runs.run-page

- Status: active
- Since: unreleased
- Source: HAL-1301 (T8); ux-checklists-t8-t9 (HAL-1360) revision 10, 1.1, 1.5, 1.6 and 1.8; states (HAL-5896) R13, R14, R18, R21, R22 and R24; microcopy revision 99, 15.2 (HAL-751); UX check R9 (HAL-12390, HAL-12411), a child run cancelled with its parent; Open run for any cancelled child run from C626 (HAL-15755); Open run for a failed child run from C642 (HAL-15864)

When a run is opened from the Runs list or from another run, the Studio shall show the run page in the active tab, one run per tab, or in the Runs page's content pane where `runs.list-column` puts it there and `runs.run-canvas` doesn't show it on its workflow's canvas, with the run's kind and workflow, the `h1` "Run" and its short id, its status chip, and when it started, then how long it took, or "updates live" while the run is live. When the run is a routine's catch-up (`trigger.catchUp`), a line under it shall say "Started at 08:12 to catch up. It was planned for 07:30 while Halonic was closed or asleep.", giving each time as a clock time for today and as the date with the clock time for another day, and adding "61 earlier times were skipped." when the catch-up rule dropped some. The run page shall show one banner only when the run needs attention: violet (the warning token, "your turn") with Review in Inbox when it waits for the user's approval or at a wait step, neutral when it waits for a time or a child run, with Open run for a child run, R24's general banner when it failed, the budget banner when it stopped at its budget, and a plain note, not a banner, when it was cancelled. When the engine's typed cause says a child run was cancelled because the run that started it ended (`events.parent-ended`), the note shall say so, "Support reply was cancelled because the run that started it ended. Nothing after the step Draft ran.", without the step before it started; a log without that cause keeps the plain note. Whenever a cancelled run has a parent, whatever ended it, the note shall be followed by Open run and the parent's short id where the page can open another run, so a for-each item whose parent the person cancelled leads to that parent too. A failed child run's banner shall likewise end with Open run and the parent's short id, after its other buttons, where the page can open another run; its fixes and Run again stay as they are. While the run is loading the page shall show its `h1` and skeleton bars; when the run can't load, "Couldn't load run" with the reason and Try again; when the run isn't in the runs that loaded, its loading state while it loads the runs again, and "This run isn't in this workspace any more." with Go to Runs only when that load hasn't got the run either, so a run that has only just started opens on its own page, with focus moving from the loading state's `h1` to the run's; and when a later load fails, the engine's line under the header, keeping what the page showed. While the run's log is read, the receipt's place shall hold a skeleton named "Loading the run"; when the log can't be read, "Couldn't read this run's log" with the reason and Try again; and when part of it is damaged, a red banner "Part of this run's log can't be read. Line 212 is damaged. Everything before it is shown, so the receipt may be incomplete." above what could be read.

On a phone, the run page shall be one column: the heading for screen readers only (the top bar says "Run #42"), except in the Runs page's content pane, where the top bar says "Runs" and the heading shows (`runs.list-column`), the header and banner as on the desktop, the receipt and Every step under them, **Details** as one row that opens a sheet with Close, and a step's events as a screen of their own with Back (HAL-10580, checklist 1.15). The header's ⋮ and 48px link rows and the receipt's Show each call sheet come later.
When the page is shown, the runs list shall note that this run's page has been opened in this window and tell its listeners once per run, so another feature can tell a run was looked at.

## Examples

- Given a run that started today at 10:40 and is still running,
  when its page is shown,
  then the header reads "Support reply", "Run 01jd8q", the chip Running and "today 10:40 · updates live", with no banner.
- Given a run with one open approval in the step Send,
  when its page is shown,
  then the violet banner reads "Waiting for your approval. *Reporter wants to send an email with Gmail.* Nothing is sent until you decide." with Review in Inbox.
- Given a routine run planned for 11 Nov at 07:30 that started on 12 Nov at 08:12 as a catch-up, with 61 earlier times skipped,
  when its page is shown on 14 Nov,
  then the line under the header reads "Started on 12 Nov at 08:12 to catch up. It was planned for 11 Nov at 07:30 while Halonic was closed or asleep. 61 earlier times were skipped.".
- Given a run waiting for its child run 7k2m9p of Verify,
  when its page is shown,
  then the neutral banner reads "Waiting for child run 7k2m9p (Verify)." with Open run 7k2m9p.
- Given a run cancelled in the step Classify,
  when its page is shown,
  then the chip reads Stopped and the plain note "Support reply was cancelled in the step Classify. Nothing after it ran.".
- Given a child run of run_c_4f2a1b that its parent's end cancelled in the step Draft,
  when the person opens it,
  then the note reads "Support reply was cancelled because the run that started it ended. Nothing after the step Draft ran." with Open run 4f2a1b, which opens the parent's page.
- Given a for-each item run of run_c_4f2a1b whose parent the person cancelled while the item was in the step Draft,
  when the person opens it,
  then the note reads "Support reply was cancelled in the step Draft. Nothing after it ran." with Open run 4f2a1b.
- Given a for-each item run of run_c_4f2a1b that failed in the step Draft,
  when the person opens it,
  then its danger banner has Run again and then Open run 4f2a1b, which opens the parent's page.
- Given a run that failed in the step Draft with the message "Model refused",
  when its page is shown,
  then the danger banner reads "Support reply failed in the step Draft. Halonic can't tell the cause yet.", and "Model refused" goes only into Copy details (`runs.run-view.unknown-cause-details`).
- Given a run id that isn't in the workspace,
  when its page is shown,
  then it loads the runs again, and then reads "This run isn't in this workspace any more." with Go to Runs.
- Given a run that has just started and isn't in the runs that loaded yet, as when **Run again** opens it,
  when its page is shown,
  then it shows its loading state, loads the runs again and shows the run, with focus on the run's `h1`, and never says the run isn't in this workspace.
- Given a run whose page was shown,
  when another feature asks the runs list whether it was opened,
  then it was, and a run whose page was not shown was not.
