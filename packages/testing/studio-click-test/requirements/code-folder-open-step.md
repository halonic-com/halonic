# studio-click-test.code-folder-open-step

- Status: active
- Since: unreleased
- Source: HAL-22571: the click step for opening a folder without `workspace.yaml` as a code folder (`studio.folder-facts`, HAL-22568 plan decision 2; HAL-20673 rail flows, section 0)

When the code folder step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, open the workspace menu and click **Open a folder…**. It shall then make the folder `Acme billing code` in Documents afresh, holding a README and `src/main.ts`, with no `workspace.yaml` and no `.halonic/`, and pick it in the shell's folder picker. WebDriver can't reach that picker, so the click test shall find it with Windows UI Automation as a dialog window with a **Select Folder** button, among the desktop's windows and among each one's children (the picker is owned by Studio's window, so UI Automation lists it under that window). It shall take the folder's edit box by its name `Folder:` or by the common dialog's id for it (1152 or 1148), or else the dialog's own Win32 Edit window under one of those ids, type the folder's path there (in the Win32 box with WM_SETTEXT) and press **Select Folder**, waiting up to 30 seconds for the picker. It shall press **Trust** if the trust check shows within 5 seconds, and then wait up to 30 seconds for Code on the icon rail. It shall pass when the rail shows Code and no Library, as for a code folder without items (`studio.desktop-rail-entries`). It shall run after every other step but the code folder offer step (`studio-click-test.code-folder-offer-step`), which runs on the folder it leaves the window on. It shall fail as `NO_OPEN_FOLDER_ROW` when the menu lacks the row, as `FOLDER_NOT_PICKED` with the reason when the folder couldn't be picked, as `NO_CODE_IN_RAIL` when the rail shows no Code, and as `LIBRARY_IN_RAIL` when it shows Library, as for a workspace project.

## Examples

- Given Studio opens the picked folder as a code folder,
  when the step runs,
  then Code is on the rail, Library isn't, and the step passes.
- Given Studio opens every folder as a workspace project,
  then the step fails as `LIBRARY_IN_RAIL`.
- Given no folder picker shows,
  then the step fails as `FOLDER_NOT_PICKED`, saying it didn't show in time.
- Given the list of steps,
  then only the code folder offer step comes after this one.
