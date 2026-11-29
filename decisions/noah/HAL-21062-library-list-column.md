# Decision: the Library's list moves into the window's list column

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21051 (the maintainer's OK on the plan for HAL-21050, whose step 3 names the Library)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:iKjzmstO+id6lMu9/rG6dMKqocIPA6uMvPwVEqa5c18b9N1EceLuDt7vNDKTMNWwWlpU6WsCvTHuG7J58nrNBg==

`library.list-column` gets one new paragraph, three new examples and one changed example. From 900px
the window draws the Library's list in its own list column (`shell.rail-frame`), so the Library no
longer shows two list columns beside the rail (HAL-21062, as Changes after HAL-21050). The page is
then the content pane alone, under a screen-reader `h1`; the list's title is an `h2`. The list and
the page share the selected kind through the tab's open item, which the window keeps. Without the
window's column, as under 900px, the page keeps its own list column, so the example of the kit's
list-column size now names that case. The window keeps the Library's list beside Agents, Workflows
and Routines (`shell.list-column-sections`); there the list opens the Library's page only when the
user picks in it, which the paragraph's last sentence and the third new example say. No test was
weakened or removed: four tests now draw the place through a harness that keeps the tab's open item,
as the shell does. The app's `studio.entry` test of every place's page finds the Library by its own
list (`library`), as it finds the Inbox since HAL-21061, in place of a "Library" row in the places,
and now also names Agents, a row below that list. It checks the Library's page first, while the tab
still shows it, and then opens the rows.

## Covers

- library.list-column
- studio.entry
