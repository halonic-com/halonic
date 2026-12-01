# paperclip.seat-mover-job

- Status: active
- Since: unreleased
- Source: HAL-19354

When the Agent tools plugin's `seat-move` job runs (every minute) with its mode on `shadow` or `act`, it shall read each connected AI connection's grant and method, the seat readings plugin's `seats` readings (a reading older than 45 minutes, with an error or without both windows counts as none; reset times are read from the plugin's UTC text, a time with no day more than an hour before its reading on the next day; a window whose reset falls after its reading and is past counts as 0% until the next reading), the runs parked for a seat that never started, and the `provider_quota` failures of the last hour. It shall treat an agent that sits on another seat than at the last pass, which the mover didn't send there, as moved by hand, and keep that agent and the agents on the seat it landed on as if the mover had just moved them, so only a full seat or parked runs move them in the next two hours. It shall plan the batch by the seat mover checklist (`paperclip.seat-mover-checklist`).

In `shadow` mode it shall move nobody and comment the plan on the log task only when it changed. In `act` mode it shall, for each move, read the agent, send its whole `runtimeConfig` back with only `aiConnection` changed, read it again and put `heartbeat` back if it changed; remember when it moved the agent, for the two hours in which only a full seat or parked runs move it again; leave an agent someone else moved since the read; not send a move whose target fails the checklist against where agents actually sit; release each run still parked on a seat its agent left, or naming no seat when the agent moved in this pass, whose retry is more than 15 minutes away (cancel it, resolve the recovery hold it leaves as restored with nothing performed, and wake its task once); comment the batch on the log task; and tell the board task once per agent and seat when an agent must move and no seat may take it. With the mode `off`, or without the Paperclip API address and key in the settings, it reads nothing and moves nobody.

## Examples

- Given the mode `shadow` and an agent on a seat at 85%,
  when the job runs twice,
  then nobody moves and the log task gets one comment with the planned move.
- Given the mode `act` and the same seat,
  when the job runs,
  then the agent's runtimeConfig is sent with only the seat changed and its heartbeat kept.
- Given two runs of an agent's task parked on a seat it left, retrying in two hours,
  when the job runs in `act` mode,
  then both are cancelled, their holds resolved, and the task woken once.
- Given a seat read at 09:47 at 100% for 5 hours with its 5-hour window resetting at 09:49,
  when the job runs at 10:00,
  then the seat counts as 0% for 5 hours and may take agents.
- Given an agent that must move and no legal seat,
  when the job runs twice,
  then the board task is told once and nobody moves.
- Given an agent the board moved by hand onto a reviewer's seat between two passes,
  when the job runs in `act` mode,
  then neither the agent nor the reviewer moves, unless the seat is full.
