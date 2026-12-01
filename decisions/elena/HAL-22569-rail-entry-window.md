# Decision: the shell opens every rail entry in a window of its own

- Task: HAL-22569
- Approval: the plan on HAL-22566 (approved by Liam, 1 Dec 2026), from rail flows lines 37–42 (HAL-20673, document `rail-flows`); Liam signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:55Mnp0rVqDqpa1wAQ2LGNHRZmW2YZDmym3VUb9OlX4JJ7dpclZq2FJk+pVCFjwx3upx0bulYesavg3b3UOD5Dg==

## What changes

`shell.focused-apps` now lets a feature add a focused app for any rail entry but Settings (`home`, `code`, `library`, `messenger`, `inbox`, `runs`, `changes`), as well as `ask`. Its example "a feature that adds `runs` makes the shell throw" becomes "a feature that adds `settings` makes the shell throw", and a new example says the shell takes `runs`.

The new `shell.rail-entry-window` covers the rail entry menu ("Open in new window"), the palette's "Open <sub-app> in new window", the window the shell builds from a rail entry when no feature added a focused app for it, and pages of another sub-app sent back to Studio's window.

No test was weakened or skipped. The test "refuses a focused app Halonic doesn't start" now adds `settings` in place of `runs`, which is now a valid app, and a new test checks that `runs` is taken.

## Why

The rail flows ask for "Open in new window" on every rail entry (line 37), one window per sub-app (line 39), the main rail unchanged (line 40), items of another sub-app sent to Studio's window (line 41) and the window kept open when the entry's rule stops holding (line 42). So the list of apps that may have a window of their own has to include every rail entry, and the rule that `runs` is refused no longer holds.

## Covers

- shell.focused-apps
- shell.rail-entry-window
