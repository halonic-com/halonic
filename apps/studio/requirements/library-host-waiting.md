# studio.library-host-waiting

- Status: active
- Since: unreleased
- Source: HAL-22175 (follow-up from the review of HAL-21569; the board's "open approvals survive a reconnect", 29 Nov 2026); `agent-host.tool-approval-routes`

Where the desktop app has an agent host, when the Library reads which listed tools of a connector wait for approval, it shall list the tools the agent host keeps as waiting for that connector (`POST /v1/tool-approvals/waiting`) after the ones this window's chats and runs left waiting, each tool once, so a window that opens or reconnects after a run noted a tool still lists it and the person can approve it there. Listing a tool shall approve nothing: a tool nobody approves stays off. When the person approves a tool in the Library, the Library shall read the list again, so the tool leaves it even when only the agent host listed it. When the agent host can't answer, the Library shall list what this window's chats and runs left waiting and report the error, and the connector's page shall keep its state, connection and secrets.

## Examples

- Given a run that noted `read_note` of `notes` waiting before the window opened,
  then the Library lists `read_note` as waiting for `notes`.
- Given that window, when the person approves `read_note` in the Library,
  then the Library is told to read the list again, no longer lists it as waiting, and the host keeps it approved.
- Given a chat turn in this window that left `read_note` waiting and the host keeping it too,
  then the Library lists `read_note` once.
- Given an agent host that refuses the waiting query and a chat turn in this window that left `archive_note` waiting,
  then the Library lists `archive_note` and reports the host's error.
