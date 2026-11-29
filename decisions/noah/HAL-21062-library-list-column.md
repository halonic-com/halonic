# Decision: the Library's list moves into the window's list column

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21051 (the maintainer's OK on the plan for HAL-21050, whose step 3 names the Library)
- Kind: user-visible

`library.list-column` gets one new paragraph, two new examples and one changed example. From 900px
the window draws the Library's list in its own list column (`shell.rail-frame`), so the Library no
longer shows two list columns beside the rail (HAL-21062, as Changes after HAL-21050). The page is
then the content pane alone, under a screen-reader `h1`; the list's title is an `h2`. The list and
the page share the selected kind through the tab's open item, which the window keeps. Without the
window's column, as under 900px, the page keeps its own list column, so the example of the kit's
list-column size now names that case. No test was weakened or removed: four tests now draw the
place through a harness that keeps the tab's open item, as the shell does.

## Covers

- library.list-column
