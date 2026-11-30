# studio-click-test.messenger-team-step

- Status: active
- Since: unreleased
- Source: HAL-21416: a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716); the Team in Messenger's list (`messenger.team-list`, HAL-20673 rail flows, line 2a)

When the Messenger's Team step runs, just after the Messenger's account pins step, so while Paperclip is still connected, and only once the step that sends a message to the seeded agent passed, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, and click Messenger on the icon rail. It shall wait up to 30 seconds for the seeded agent's row in the list "Team" in the window's list column (`messenger.team-list`), then require that the row says what the agent is doing in one of the Messenger's words for it, and that no sidebar in the window shows the group headed "Team". Once Messenger opened, the step shall click Library on the rail again, whatever it read, and it shall give the window its size back whatever it found. It shall fail as `NO_MESSENGER_IN_RAIL` when the rail has no Messenger, as `NO_TEAM_ROW` when the Team has no row for the seeded agent, as `NO_STATUS` when that row says nothing the agent does, and as `TEAM_GROUP_SHOWN` when the window still shows the Team group.

## Examples

- Given the demo with the seeded agent idle,
  then the step passes, having clicked Messenger and then Library, and the window is 800 × 600 again.
- Given a list column with no Team,
  then the step fails as `NO_TEAM_ROW`, and Library is clicked all the same.
- Given a Team row with no status,
  then the step fails as `NO_STATUS`.
- Given a window that still shows the Team group,
  then the step fails as `TEAM_GROUP_SHOWN`.
- Given the message step failed,
  then the step is skipped.
