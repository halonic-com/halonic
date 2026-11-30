# fs-node.tool-approval-waiting

- Status: active
- Since: unreleased
- Source: HAL-21569 (step 5e of the plan on HAL-21548; the board's "open approvals survive a reconnect", 29 Nov 2026); `fs-node.tool-approval-files`

When asked which tools of one source in one workspace wait for approval, the file tool approval store shall answer every tool its `waiting.json` holds, each with its waiting versions oldest first, sorted by name in UTF-16 code-unit order, read from the profile, so a client that connects after a run noted a tool still lists it. A tool that was approved or revoked since shall not be listed. It shall refuse a store folder inside the workspace, as for every other call. If the waiting file can't be read, then it shall list none, as the next note starts the file again; if a newer Halonic wrote it, then it shall throw and leave the file alone.

## Examples

- Given the tool `lookup` of `notes` noted waiting twice, in two versions,
  when a new store on the same folder lists what waits for `notes`,
  then it lists `lookup` with both versions, oldest first.
- Given `lookup` waiting and then approved,
  when the store lists what waits,
  then it lists nothing.
- Given a source with no folder yet,
  when the store lists what waits,
  then it lists nothing and creates no folder.
- Given a damaged `waiting.json`,
  when the store lists what waits,
  then it lists nothing.
- Given a `waiting.json` a newer Halonic wrote,
  when the store lists what waits,
  then it throws and the file is unchanged.
