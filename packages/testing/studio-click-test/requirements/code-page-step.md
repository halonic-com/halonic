# studio-click-test.code-page-step

- Status: active
- Since: unreleased
- Source: HAL-21076, the reviews of #6924 and #6938: a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716)

When the steps of `studio-click-test.files-tree-step` have run, the click test shall widen the window to 1280 × 800, the size of `files.code-page`'s example, and click Code on the rail (`files.rail-entry`, `files.code-page`), since Code isn't in the Places list; Code shows on the rail for the demo because its `examples/` folder is a code folder (`studio.folder-facts`). It shall find Code's list column by its "Code" title and require, in that column, the file tree's rows and the "Show" chips with All and Problems (`files.code-list-chips`), and beside it the content pane reading "No file open" over "Pick a file in the list to open it.". It shall then type "writer" in the column's "Search files", click the row of `hubs/support/agents/writer.agent.yaml`, and pass when the pane's head shows `writer.agent.yaml` as its level-2 heading with `hubs/support/agents` under it (`files.code-pane-header`). Whatever it found, it shall give the window its size back. It shall fail with the first failing part's code: `NO_CODE_IN_RAIL` when the rail has no Code, with the screen's last words in its note, `NO_CODE_PAGE` without the titled list column, `NO_CODE_TREE` without rows, `NO_CODE_CHIPS`, `NO_EMPTY_PANE`, `NO_FILE_ROW` when the search shows no row for the file, and `NO_PANE_HEADER` when the head doesn't show, its note saying whether the name showed without the folder.

## Examples

- Given the demo with Code on the rail,
  then the step passes, having typed "writer" and clicked the file's row, and the window gets its 800 × 600 size back.
- Given a rail without Code, as for a folder the app finds no code in,
  then the step fails as `NO_CODE_IN_RAIL`, and the window gets its size back.
- Given Code's page without the chips,
  then the step fails as `NO_CODE_CHIPS`, having typed nothing.
- Given a pane head that shows `writer.agent.yaml` without its folder,
  then the step fails as `NO_PANE_HEADER`, and its note names `hubs/support/agents`.
- Given a word copied from a file that no longer holds it, or an Acme example without `hubs/support/agents/writer.agent.yaml`,
  then the package's own tests fail.
