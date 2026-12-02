# files.ui.file-tab

- Status: active
- Since: unreleased
- Source: HAL-329 files flow 3.4 (Save A: no Save button, no unsaved dot); HAL-1293; component specs 24.7

The Studio shall open a file picked in Code's tree in Code's content pane (`files.code-page`); a file's own tab is named by the file's name. When the user Ctrl-clicks, Cmd-clicks or middle-clicks a file's row in the tree, the Studio shall open the file in a new tab. A file, in its tab or in Code's content pane, shall show its text in the code editor, send every edit to the workspace's files so they save by themselves, show changes the editor didn't make (the workspace's Undo, a rename), and show a loading state, "This file isn't in this workspace any more." with **Go to Files** for a missing file, which shows the file's place in Code's list column, and "Couldn't open this file" with the reason when it can't be read.

## Examples

- Given the window opens the item `file/workspace/hubs/p/hub.yaml`, then the tab reads `hub.yaml`.
- Given the user Ctrl-clicks `models.yaml` in Code's tree, then the window opens it in a new tab.
- Given `docs/gone.md` open in its own tab and missing, when the user picks Go to Files, then the tab shows Code's page and its tree is asked to show `docs/gone.md`.
- Given the tab shows `models.yaml`, then its heading reads `models.yaml`, the text is in the editor and the editor's name for a screen reader is "models.yaml, YAML editor. Press Escape, then Tab, to leave the editor." (Markdown for `.md`, "text" otherwise).
- Given the user types in the editor, then the workspace's file gets the new text as one undo step for that file, and the tab shows no Save button and no unsaved dot.
- Given the user undoes with the workspace's Undo, or another feature changes the file, then the editor shows the file's new text and the next keystroke builds on it.
- Given the file is still loading, then grey bars show and the editor does not.
- Given the file is gone from the workspace and not in the trash, then the tab reads "This file isn't in this workspace any more." with Go to Files and no editor shows.
- Given the file can't be read, then the tab reads "Couldn't open this file" with the reason.
