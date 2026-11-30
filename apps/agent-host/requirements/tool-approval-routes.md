# agent-host.tool-approval-routes

- Status: active
- Since: unreleased
- Source: HAL-21569 (step 5e of the plan on HAL-21548; the board's "open approvals survive a reconnect", 29 Nov 2026); design note `decisions/liam/HAL-21552-app-rules-design.md` ("Tool approvals … not rewritten"); `fs-node.tool-approval-files`; `fs-node.tool-approval-waiting`; replaces `studio.src-tauri.tool-approval-folder`

Where the agent host has a profile folder, it shall keep the listed tool approvals in the profile's `tool-approvals` folder, in the files of the CLI's `FileToolApprovalStore`, and shall serve them on `POST /v1/tool-approvals/get`, `…/list`, `…/approve`, `…/revoke`, `…/note-waiting`, `…/forget-waiting` and `…/waiting`, so a client reads and changes approvals only through the host and writes no approval file itself. Every body shall name the workspace by its path and a source; the host shall key the approvals by the workspace's real path. When the workspace is not one the host serves, the host shall answer 404 `unknown_workspace` and read or write nothing. The page's request shall carry no file name or folder: the host shall work out the source's folder and the approval's file itself. When a client asks which tools of a source wait for approval, the host shall answer every tool noted waiting and not approved, revoked or left out of a later listing of its source since, read from the profile, so a client that connects after a run noted it lists it and can approve it. An approval saved through the host shall be the one a person approved in that client: no tool the model can call reaches these routes. If an approval can't be read, then the host shall answer 409 `approval_unreadable` with the `source` and the `toolName` (`null` when that can't be read either) and no path; if the store refuses to write an approval, 400 `approval_invalid`; and for any other failure, 500 `approvals_failed`. The 400 and the 500 shall carry a fixed message and no path, and the host shall write the detail to its standard error. Without a profile folder the host shall serve none of these routes.

## Examples

- Given a workspace the host serves,
  when a client approves `lookup` of `notes` through the host,
  then `<profile>/tool-approvals/<hash of [real path, "notes"]>/<hash of "lookup">.json` holds it, private to the user, and the CLI's store reads it.
- Given a run that noted `lookup` waiting through one client,
  when a second client connects afterwards and asks what waits for `notes`,
  then it lists `lookup` with its version, approves it, and nothing waits any more.
- Given a folder the host doesn't serve,
  when a client asks for its approvals,
  then the answer is 404 `unknown_workspace` and no folder is made.
- Given a tool name such as `../../escape`,
  when a client approves it,
  then the file is the hash of the name inside the source's folder, and nothing is written elsewhere.
- Given a damaged approval file,
  when a client asks for it,
  then the answer is 409 `approval_unreadable` naming `notes` and `lookup`, and the client throws `UnreadableToolApprovalError`.
- Given a source with no folder,
  when a client revokes one of its tools,
  then the answer is 200 and no folder is made.
- Given the profile folder inside the workspace,
  when a client approves a tool of it,
  then the answer is 500 `approvals_failed` and nothing is written.
