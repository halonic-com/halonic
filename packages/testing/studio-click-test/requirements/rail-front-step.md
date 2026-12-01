# studio-click-test.rail-front-step

- Status: active
- Since: unreleased
- Source: HAL-21422: the click step for the window coming to the front (`studio.folder-facts`, HAL-20673 rail flows, line 7) and for an entry that appears (`shell.rail-entry-appears`, line 9)

When the rail front step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, and click Library on the icon rail, so the tab is on neither Code nor a file and the rail may drop Code. It shall wait up to 20 seconds for Code on the rail, which the demo shows for its one code file, `examples/refund-question.json`. A page script shall then read that file, remove it through the shell's file commands, past Studio's own saving as another program's change is, and send the window the focus event it gets when it comes to the front, since WebDriver can't put another program's window in front of Studio's and Studio's back again. The step shall wait up to 20 seconds for Code to leave the rail. A second page script shall then write the file back with the text the first one read and send the focus event again, whatever the step found and before an error of the step's own is passed on. The step shall then wait up to 20 seconds for Code to be on the rail again, and shall pass when Code's button then sits in an entry marked as one that appeared (`data-rail-appeared`), the one that fades in, and the window's polite live region says "Code is now in the sidebar." within 20 seconds (`shell.rail-entry-announce`, HAL-22564). It shall run right before Code's page step (`code-page`), which reads the rail after the file is back. It shall fail as `NO_LIBRARY_IN_RAIL` or `NO_CODE_IN_RAIL` when the rail lacks that entry at the start, as `FILE_NOT_REMOVED` when the first script couldn't remove the file, with what it answered, as `FILE_NOT_RESTORED` when the second couldn't write it back, as `CODE_STAYED` when the rail still shows Code with the file removed, as `CODE_NOT_BACK` when it shows none with the file back, as `NO_FADE_MARK` when Code is back in an entry without the mark, and as `NOT_ANNOUNCED` when the live region doesn't say it.

## Examples

- Given the demo with its example file,
  when the step runs,
  then Code leaves the rail and comes back marked as appeared, the file holds its text again, and the step passes.
- Given a Studio that reads the folder's facts only at start,
  then the step fails as `CODE_STAYED`, and the file is written back first.
- Given the file is written back and the rail shows no Code,
  then the step fails as `CODE_NOT_BACK`.
- Given Code comes back in an entry without the mark,
  then the step fails as `NO_FADE_MARK`.
- Given no open demo folder holds the file,
  then the step fails as `FILE_NOT_REMOVED`, and nothing is removed.
- Given the list of steps,
  then this step comes right before Code's page step.
