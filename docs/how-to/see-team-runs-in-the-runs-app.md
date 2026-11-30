# See your teams' runs on the Runs page

The Runs page lists the runs of your open workspace and the agent runs of every
Paperclip team you are connected to, in one list. This page says what the list
shows and what to do when a team can't be read.

## What the list shows

- **Order.** Runs that need you, failed runs and running runs come first. Then
  there is one group per day, and each group is newest first.
- **Workspace runs** keep their own statuses. Test runs are left out.
- **Team runs** read "Ada · CTO" (agent and role), then the task, such as
  "ACME-7 Fix the login", then the team, such as "Paperclip · Acme".

Team runs follow a few rules of their own:

- Only the last 30 days are listed. Older team runs are not.
- A team run is Queued, Running, Done, Failed or Stopped. A timed-out run
  shows as Failed. A cancelled or interrupted run shows as Stopped, not Failed.
- The cost is what was paid, or the tokens used when no cost is known.

To see one team's runs, pick the team in the **Runs in** chip.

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

Clicking a team run opens nothing yet.

See also [sign in to Paperclip again](sign-in-to-paperclip-again.md).

## See an open run on its workflow's canvas

In the Runs app, a run you open beside the list shows on its workflow's
canvas, with **Every step** and **Details** in a side panel. Pick a step on
the canvas or in Every step to open it. If the run is in its own tab, the window
has one pane, you're on a phone, or the pane beside the list is narrower than
720px, you see the run page instead.
