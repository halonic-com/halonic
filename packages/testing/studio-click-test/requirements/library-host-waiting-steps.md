# studio-click-test.library-host-waiting-steps

- Status: active
- Since: unreleased
- Source: HAL-22236: the click step for `studio.library-host-waiting` (finding 3 of the review of HAL-22175), a connector whose listed tool waits for approval across a restart

When the library waiting run step runs, on an app the runner quit fully and started again first, so its agent host is the one a fresh app starts, the click test shall put the window on the workspace with no Settings over it, write the demo's `library/connectors/acme-notes.connector.yaml`, a stdio connector named "Acme notes" whose command is `perl` with the click test's Acme notes server as its `-e` program, an MCP program that lists one tool, `read_note`, and add `connectors: [acme-notes]` to the end of the Reporter's file in its own line ends. In a wide window (`studio-click-test.wide-window`) it shall close the demo and open it again, so the demo reads both files, open Routines, press Weekly report's Run now, press Trust when the run's trust check shows within 20 seconds (a demo already trusted shows none), and wait up to 30 seconds for its "Run started · Weekly report" toast, then open the Inbox, Library, its Connectors tab and the Acme notes row, and wait up to 90 seconds for the connector's Status section to say `"read_note" stays off until you review it.` under "Off until you review them", pressing Try again whenever the page says "Couldn't list the tools: …". It shall pass then, and leave the files for the next step; otherwise it shall fail as `REPORTER_NOT_SEEDED` when the Reporter already names connectors (writing nothing), `NO_ROUTINES`, `NO_ROUTINE`, `NO_RUN_NOW`, `RUN_NOT_STARTED`, `NO_CONNECTORS_TAB`, `NO_CONNECTOR` or `TOOL_NOT_WAITING` (whose note ends with the toast's run id and the last words of Weekly report's newest run, opened from Runs), and take the connector away again: the Reporter's line, then the connector's file, then the `library/connectors/` folder when nothing else is in it.

When the library waiting after restart step runs, on an app the runner quit fully and started again first, the click test shall open the demo from Welcome, then, in a wide window, open the Acme notes connector the same way and wait up to 30 seconds for its Status section to list `read_note` under "Off until you review them", which after the restart only the agent host can list. It shall then press Review tools, then "Approve all (1)" in the review, and, with no other click, key or window switch, wait up to 30 seconds for the line to leave the page while the loaded Status section says "Nothing refused since Halonic started.". It shall pass when both hold, so a blank page or a Status section still loading never passes, and fail as `NOT_LISTED_AFTER_RESTART`, `NO_REVIEW_TOOLS`, `NO_APPROVE_ALL` or `STILL_LISTED` otherwise. It shall need the run step, and take the connector away again, pass or fail, the empty `library/connectors/` folder included. Both steps shall read the Library's words from the Library feature's words files, so a copy change moves the steps with it.

The Acme notes server shall answer, one JSON line per request, `initialize` with the client's protocol version when it knows it (else `2025-06-18`) and a `tools` capability, `tools/list` with `read_note` alone, `tools/call` with one text result and `ping` with an empty result; a notification gets no answer, any other method JSON-RPC's "method not found", and a line that isn't a request its parse error. The Perl program shall answer each line as the click test's own answers do.

The run step shall come right after the WSL setup step and need it as well as the engine step, because on Windows only the agent host starts a connector and keeps its waiting tools, and it runs in WSL; the after-restart step shall come right after the run step, and the notice bell's step right after that.

## Examples

- Given a Reporter file with no connectors, a Run now that asks to trust Acme, and a run whose Status then lists `read_note`,
  then the run step passes and leaves both files written.
- Given a Reporter file that already names connectors,
  then the run step fails as `REPORTER_NOT_SEEDED` and writes nothing.
- Given a run whose Status never lists the tool,
  then the run step fails as `TOOL_NOT_WAITING`, and the Reporter's file and the connector's file are as before the step.
- Given a restarted app whose Status lists `read_note` and drops it after "Approve all (1)",
  then the after-restart step passes and takes the connector away.
- Given a restarted app whose Status lists nothing,
  then the after-restart step fails as `NOT_LISTED_AFTER_RESTART` and takes the connector away.
- Given a Status that still lists `read_note` after "Approve all (1)",
  then the after-restart step fails as `STILL_LISTED`.
- Given a page that goes blank after "Approve all (1)",
  then the after-restart step fails as `STILL_LISTED`.
- Given the client's `initialize` asking for `2025-11-25`,
  then the server answers `2025-11-25`; asked for `1999-01-01`, it answers `2025-06-18`.
