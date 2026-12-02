# studio-click-test.files-tree-step

- Status: active
- Since: unreleased
- Source: HAL-20764, the review of #6871 (HAL-20744): a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716); through Code's list column, with no Studio | Files switch, HAL-22832 (decided on HAL-22831, option A)

When the steps of `studio-click-test.places-open` have run, the click test shall widen the window to 1280 × 800, click Library and then Code on the rail, and check the file tree of the demo in Code's list column, reading every part under that column, since a page in a tab behind can hold a second, hidden tree (`files.ui.tree-search`, `files.ui.tree-rows`). It shall type "writer" in "Search files" and pass that search when a count shows under the field, every file row the tree shows has the text in its path, and the count reads the words for that many rows, such as "1 file". While that search holds the folders open, it shall read a row at least 32px high with 8px corners, the tree's 10px of padding, a row at the top starting 13px in, and a row one level in starting 16px further in. It shall press Escape and require no count and as many rows as before the search, then do the same for "agents/", which reads "3 files" in a fresh demo. Once the searches pass, it shall require no Studio | Files switch in the window (`files.code-page`). Whatever it found, it shall give the window its size back. It shall fail with the first failing part's code: `NO_CODE_IN_RAIL` without Code on the rail, `NO_FILE_TREE` without rows or the field, `NO_SEARCH_COUNT`, `SEARCH_SHOWS_OTHER_FILES` when a file row lacks the text or a search shows no file row at all, `SEARCH_COUNT_WRONG`, `NO_NESTED_ROW` when no row sits one level in, `TREE_ROW_LOOK` with every size that is off in its note, `SEARCH_NOT_CLEARED` when the count stays after Escape, `TREE_NOT_BACK` when the rows differ from before, and `SIDEBAR_SWITCH_SHOWS` when the switch still shows.

## Examples

- Given the demo, whose tree shows `writer.agent.yaml` under `hubs`, `support` and `agents` for "writer" with "1 file" under the field,
  then step 35 passes, having typed "writer" and "agents/" and pressed Escape twice.
- Given a rail without Code,
  then step 35 fails as `NO_CODE_IN_RAIL`, and the window gets its 800 × 600 size back.
- Given a window that still shows the Studio | Files switch beside Code's list column,
  then step 35 fails as `SIDEBAR_SWITCH_SHOWS`.
- Given a tree that shows 2 file rows for "writer", one without it in its path,
  then step 35 fails as `SEARCH_SHOWS_OTHER_FILES`.
- Given a tree that shows a count for "writer" but no file row,
  then step 35 fails as `SEARCH_SHOWS_OTHER_FILES`.
- Given Code's list column showing its rows without the "Search files" field,
  then step 35 fails as `NO_FILE_TREE`, having typed nothing.
- Given a tree that shows 1 file row for "writer" under a line that reads "2 files",
  then step 35 fails as `SEARCH_COUNT_WRONG`, and its note names "1 file".
- Given rows 28px high with 6px corners,
  then step 35 fails as `TREE_ROW_LOOK`, and its note names both.
- Given a tree that shows 2 more rows after Escape than before the search,
  then step 35 fails as `TREE_NOT_BACK`.
- Given a word copied from a file that no longer holds it, or an Acme example where "writer" no longer matches 1 file and "agents/" 3,
  then the package's own tests fail.
