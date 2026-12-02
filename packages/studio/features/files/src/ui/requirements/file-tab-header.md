# files.ui.file-tab-header

- Status: active
- Since: unreleased
- Source: HAL-12215 (F1 of the Studio check HAL-12213); files flow 4.2 and 6.1; UX checklist 8.5 and 8.11

The head of a file's tab shall show the file's name, then its folder in muted text, then a ⋮ menu named "More actions for *name*" with **Rename**, **Copy path** and **Delete**. For a file that defines an agent, a workflow or a routine, the menu shall start with **Open as agent** (or **workflow**, **routine**), which opens that item's page as the window opens a found item. **Rename** and F2 anywhere in the tab shall open Code's page in the tab, with the file in its content pane, and ask Code's list column to edit the file's name in its row so the user sees the row; in Code's content pane they edit the name in Code's list column at once (`files.code-page`). **Copy path** shall put the path on the clipboard and say "Copied *path*". **Delete** shall delete the file as the Delete key does. A file at the top of the workspace shows no folder.

## Examples

- Given `hubs/p/agents/a.agent.yaml` is open, then the head reads `a.agent.yaml` and, in muted text, `hubs/p/agents`.
- Given `models.yaml` is open, then the head shows no folder.
- Given the user opens the ⋮ menu, then it lists Rename, Copy path and Delete.
- Given `hubs/p/agents/sorter.agent.yaml` is open, when the user opens the ⋮ menu, then it lists Open as agent, Rename, Copy path and Delete, and Open as agent opens the agent `sorter` of the hub `p`.
- Given the user picks Rename, or presses F2 in the editor, then the file's row in the tree shows its name field.
- Given `models.yaml` open in its own tab, when the user picks Rename, then the tab shows Code's page with `models.yaml` in the content pane and its row's name field in the list column.
- Given the user picks Copy path, then the clipboard holds `hubs/p/agents/a.agent.yaml` and the toast reads "Copied hubs/p/agents/a.agent.yaml".
- Given the user picks Delete, then the file is deleted and the tab shows "This file was deleted" with Undo.
