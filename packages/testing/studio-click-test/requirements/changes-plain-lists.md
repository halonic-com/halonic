# studio-click-test.changes-plain-lists

- Status: active
- Since: unreleased
- Source: HAL-21397, the click step for `source-control.plain-lists` that the review of #7009 (HAL-20958) left to a follow-up

When the Changes plain lists step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open Changes from Places, and wait up to 30 seconds for the page to read the folder. When the page offers Turn on history, as the demo's folder does, it shall press it, which makes no version, so every demo file is a change; it shall then wait up to 30 seconds for a row in the active tab's "Since your last version" list. It shall read the first row's height and inset, and where on screen the first row's content and the list's heading's words start: each element's left edge plus its left padding. It shall fail the step as `NO_CHANGES` when Changes doesn't open, as `NO_GIT` or `CHANGES_LOAD_FAILED` when the page says git is missing or the changes couldn't load, as `NO_CHANGED_ROWS` when no row shows in time, as `PLAIN_ROW_SIZE`, naming what it read, unless the row is at least 56px high with its content 12px in, and as `HEADING_INSET`, naming both positions, unless the heading's words start within a pixel of the row's content. It shall give the window its size back afterwards.

## Examples

- Given a demo without history,
  when Turn on history lists its files with a 56px first row and the heading, both 12px in,
  then the step passes and the window is 800 × 600 again.
- Given a first row 44px high,
  then the step fails as `PLAIN_ROW_SIZE`, naming 44px.
- Given a heading and rows both 16px in,
  then the step fails as `PLAIN_ROW_SIZE`, naming 16px.
- Given a heading 16px in over rows 12px in, both boxes at the same left edge,
  then the step fails as `HEADING_INSET`, naming where each starts on screen.
- Given a heading and rows both 12px in, with the heading's box 4px right of the rows',
  then the step fails as `HEADING_INSET`, naming where each starts on screen.
- Given a page that says Halonic needs git,
  then the step fails as `NO_GIT`.
- Given a page that says "Couldn't load changes",
  then the step fails as `CHANGES_LOAD_FAILED`.
- Given Places with no Changes,
  then the step fails as `NO_CHANGES`.
- Given history turned on with nothing listed,
  then the step fails as `NO_CHANGED_ROWS`.
