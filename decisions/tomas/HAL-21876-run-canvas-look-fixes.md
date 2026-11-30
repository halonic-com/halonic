# Decision: a content pane narrower than 720px shows the run page, not the run's canvas

- Approval: Liam approves this note by signing it
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:fkaoylp/PsOnWtMyFhioakx4ZjpH2xZk4+PN/EE90GdYVO+hdDu6s3y05E8qBXGI9iGEF/ROxMR9DeJFrmgzDw==
- Task: HAL-21876

`runs.run-canvas` gains one fallback: while the Runs page's content pane is narrower than 720px,
an open run shows on the run page as before, because there the canvas beside the 360px card is
narrower than the card and too narrow to read a step (Noah's look check of #7212).

## Covers

- runs.run-canvas

## What changes

The requirement's last sentence lists where the run keeps the run page. It now adds "while the
content pane is narrower than 720px (where the canvas would be narrower than the card)", with an
example for a window 1024px wide. From a 720px pane, about a 1180px window with the list column,
the run shows on its canvas as before.

## Why

At 1024px wide the canvas column was 234px and a step's card 51px wide; at 900px it was 152px and
the workflow was cut off under the card. The run page reads well at those widths, and it is what
one pane, a run's own tab and a phone already show.

## What doesn't change

No test is weakened or removed. At 720px and wider the run shows on its canvas exactly as before,
and every other clause of `runs.run-canvas` stays as it is.
