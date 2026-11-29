# messenger.activity-steps

- Status: active
- Since: unreleased
- Source: the commands-and-thinking document on HAL-18568 (revision 1), which the board approved on 25 Nov, 15:04 UTC, with Julian's conditions on HAL-18569 and his yes to thinking in the security review of halonic#7161; the acceptance rows P6 on HAL-20218; built on HAL-18567.

While an agent's run goes, its activity panel shall show a **Commands and thinking** section between **Task** and **Pull requests** with the run's newest 3 steps, and "All 11 steps ›" when it has more. Once the run ended, its **Last run** card shall offer "Commands and thinking · 11 steps ›". Either way into the list shall show the run's newest steps, up to the 100 one read carries, oldest first, under **‹ Activity**, which takes the focus and goes back to the link that opened it. A command shall show as text in monospace, with each value the source hid as a muted "•••" with "Hidden" as its tooltip; a command the source couldn't check as "Ran a command"; another tool as its fixed label; a failed step with a **Failed** tag; and thinking as plain text, never as markup. When no step is thinking, the list shall say "No thinking shared in this run.". The panel shall say "No steps yet." for a run with none, "This agent's commands can't be shown here." for an agent whose log the source can't read, and "Couldn't read the commands." with **Try again** when the first read fails; if a later read fails, it shall keep the steps last read under "The engine isn't answering. Showing what it said last.". The steps shall be read only while the panel is open, every 3 seconds while the run goes, and held in the panel's memory only, never stored. No word shall call them safe, secure, redacted or filtered. The panel is the board's own, on its own machine; before it is ever shown to anyone else, commands and thinking shall go off by default (Julian's condition on HAL-18567).

## Examples

- Given Liam working on ACME-9, whose run has run `pnpm test` and 4 more steps,
  when the person looks at his activity panel,
  then it shows the newest 3 steps and "All 5 steps ›".
- Given Liam's last run ended with 2 steps,
  when the person picks "Commands and thinking · 2 steps ›",
  then the list shows both, with "Done" in its top line and focus on **‹ Activity**.
- Given Liam's chat with the activity panel closed,
  when Liam runs commands,
  then nothing reads the run's steps.
