# Decision: the click test's places step also looks for the Changes content pane in a wide window

- Approval: the Paperclip task HAL-20952 (follow-up to HAL-20732, which put Changes in a list column beside a content pane)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:EZesX4XKJIKF9YtVAehV2uZBjJr5KK+LD7T8y4lNSN7gI4dngF9a7RLqFBUA8l3JzFVYzcqJ0A030nst4osjDQ==

## What changes

`studio-click-test.places-open` widened the window only for Runs, to require the runs table in its
content pane. It now does the same for Changes: when Changes shows a folder with history, the step
widens the window to 1280 × 800, requires the content pane's `h2` "Changes"
(`source-control.list-column`), and gives the window its size back. The pane's heading is an
`h2`, so the page's own `h1` "Changes" and the Places list's Changes don't count. A Changes page
without history or git ("Keep a history of your work", "Halonic needs git to keep versions.") has
no content pane, so the step doesn't widen the window for it. Without the heading the step fails
as `NO_CHANGES_WIDE_PAGE`, like `NO_RUNS_WIDE_PAGE` for Runs.

Nothing is taken out: every existing check of the step stays, and its tests only gain assertions.

## Why

`source-control.list-column` is active, and only unit tests checked its layout; the click test
never looked for the content pane the requirement describes. Changes draws its list column and
content pane at any desktop width, so the installed app's 800 × 600 window shows them too. The
step still widens the window, as it does for Runs, so it checks the pane at the size the
requirement's examples use (1280 × 800), with the sidebar docked beside it.

The examples of `studio-click-test.places-open` now name the step by its number in the README's
table, 32, where they said 16.

## Covers

- studio-click-test.places-open
