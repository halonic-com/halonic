# Decision: Run and Send stay on while the agent host starts; an early press waits, then starts by itself

- Task: HAL-21951 (follow-up to HAL-21485; the design check's finding on HAL-21881)
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21951 (the CTO: "Decision: option 1 … While the host starts, Run (workflow page, Run now, Try it) and Send stay on. One early press waits and then starts by itself.")
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Dmkoah/doJT5FQCMyWZUmLd5tDJfUz2zPR8fy3osn3jY9MjjAB631RDxx4QtApIsxhGtsPmtVXdq0niZ5to7Dg==

## What changes

- `runs.sandbox-cant-run`: before, while the first sandbox check hadn't answered, the controls that
  would start a program were unavailable and described by "The engine is still starting…". That
  line is gone from every screen. The controls now stay on. A press made before the check answered
  waits: the control is busy, and from 2 seconds the waiting line "Getting runs ready…" shows with
  the time waited and **Cancel**. One press waits per control; more presses do nothing. **Cancel**,
  or leaving the page, drops it. When the check passes, or can't run (today's rule: nothing is
  disabled on a guess), the press starts by itself with the inputs from the press, and "Runs are
  ready. Starting now." is read. When the check refuses, nothing starts: the Callout shows and its
  first line takes focus. A refusal still disables the controls as before.
- `workflows.page.cant-run`: Run opens the start card at once while the check runs; the card's
  **Start run** is the press that waits. Its input can't change while it waits, and the card's own
  **Cancel** closes it and drops the press, so the waiting line has no Cancel of its own there.
- `routines.page.cant-run`: **Run now** waits the same way, after the run dialog where the routine
  asks first, with the waiting line at the top of the column.
- `agents.chat.sandbox`: Send waits the same way, with the waiting line under the box. The message
  that goes is the one sent; on a refusal it stays in the box.
- `kit.chat-composer`: a new `sendBusy` shows Send's busy state, and Send and Enter do nothing
  while it holds. Nothing it did before changes.

## Why

Since HAL-21485 the workspace opens while the agent host still starts, and the status bar says
"Getting runs ready…". The old line showed next to it and called the host "the engine". The design
check asked for Run and Send to stay on, with an early press that runs by itself. It's the same run
with the same sandbox check, only later: a waiting press never runs without the sandbox, so it
gives a run no new power.

## Tests

No test was skipped. Five tests checked the rule this note withdraws (controls off, described by
"The engine is still starting…", until the check answers) and are replaced by tests of the new
rule, under the same requirement:

- `runs`: "keeps Run off, saying the engine is still starting, until the first check answers" and
  "goes from the starting line to the Callout when the first check refuses" become "keeps Run on,
  with no line, until the first check answers, then follows it", and the new
  `early-press.test.tsx` checks the waiting press: busy, the line from 2 s with its time, one press
  only with the inputs from the press, Cancel, leaving the page, a refusal moving focus to the
  Callout, and a check that can't run.
- `workflows`: "keeps Run unavailable, saying the engine is still starting…" becomes "keeps Run on
  until the check answers; Start run waits, busy, then starts by itself", plus a test for a
  refusal. "makes an open start card's Start run unavailable too…" now checks that Start run stays
  on while the check runs, instead of being described by the old line; the rest is unchanged.
- `routines`: "keeps Run now unavailable, saying the engine is still starting…" becomes "keeps Run
  now on until the check answers; a press waits, busy, then starts by itself", plus a refusal test.
- Try it chat: "makes Send wait, saying the engine is still starting…" becomes "keeps Send on until
  the check answers; a sent message waits, busy, then goes by itself", plus a refusal test.
- `kit`: new tests for `sendBusy`.

## Covers

- runs.sandbox-cant-run
- workflows.page.cant-run
- routines.page.cant-run
- agents.chat.sandbox
- kit.chat-composer
- packages/studio/features/runs/src/sandbox-cant-run/sandbox-cant-run.test.tsx
