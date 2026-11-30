# See your teams' runs in the Runs app

The Runs page lists the runs of your open workspace and the agent runs of every
Paperclip team you are connected to, in one list. This page says what the list
shows and what to do when a team can't be read.

## What the list shows

- **Newest first.** Workspace runs and team runs are merged by start time.
- **The last 30 days.** Older team runs are not listed.
- **Workspace runs** show as before. Test runs are left out.
- **Team runs** read "Ada · CTO" (agent and role), then the task, such as
  "ACME-7 Fix the login", then the team, such as "Paperclip · Acme".
- **Status.** A run is Queued, Running, Done, Failed or Stopped. A timed-out run
  shows as Failed. A cancelled or interrupted run shows as Stopped, not Failed.
- **Cost.** What was paid, or the tokens used when no cost is known.

The list updates by itself every 30 seconds while the Runs page is open. A team
you connect later joins the list on the next update.

## When a team can't be read

If a team can't be read, the list keeps that team's last rows and adds one line
naming the team and its error. The other teams' runs and your workspace runs
stay in the list. The line goes when the team answers again.

If Halonic can't list your teams at all, one line says so and your workspace
runs still show. Without a connection to Paperclip, the page shows workspace
runs only.

## Not there yet

Opening a team run, **Costs ›**, Stop and Run again do nothing yet.

See also [sign in to Paperclip again](sign-in-to-paperclip-again.md).
