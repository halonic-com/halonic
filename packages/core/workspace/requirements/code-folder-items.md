# workspace.code-folder-items

- Status: active
- Since: unreleased
- Source: HAL-22570 (plan on HAL-22568, decisions 1–5)

When `loadWorkspace` reads a folder with `layout: "code-folder"`, the workspace package shall list, read and version only the folder's `.halonic/` folder, place its files as the registered kinds place them at a workspace project's root, skip Halonic's own data there (`review`, `proposals`, `briefs`, `staging`) and a hub's own `.halonic/` without an issue, warn about any other file no kind places as at a project's root, report no issue for a missing `.halonic/workspace.yaml`, which is optional there, and give every path it returns (`files`, `issues`, `ignored`, `leftOut`, `ruleFiles`) from the folder's root with the `.halonic/` prefix. `folderLayoutOf` shall call a folder a workspace project when `workspace.yaml` is at its root, and a code folder otherwise.

## Examples

- Given a code folder with `.halonic/agents/clerk.agent.yaml`, when it is loaded, then that agent loads at the path `.halonic/agents/clerk.agent.yaml`.
- Given `.halonic/review/x.json` and `.halonic/proposals/y.json`, when the code folder is loaded, then neither is read, ignored or an issue.
- Given a file under `src/`, when the code folder is loaded, then it is never listed or read, and changing it doesn't change the version.
- Given `.halonic/agents/clerk.yaml`, when the code folder is loaded, then it is ignored with the misplaced-file warning naming `.halonic/agents/clerk.yaml`.
- Given a workspace project with `.halonic/agents/clerk.agent.yaml`, when it is loaded without a layout, then its root `.halonic/` is still never read.
