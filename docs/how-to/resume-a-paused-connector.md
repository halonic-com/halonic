# Resume a paused connector

A local integration's connector is paused when its code does something its
permission sheet (`integration.yaml`) doesn't allow. Two things pause it:

- the code sends a request to a host the sheet doesn't list;
- the code tries to send a secret where the sheet doesn't allow it.

The kit refuses both requests before anything is sent. Only a request sent by
the integration's own code pauses it: a redirect the service sends to an
unlisted host is refused too, but pauses nothing.

The call that broke the rule fails, and so does every other call in flight on
that connector's runner. The connector then doesn't start again, in this run or
in a later one, until you resume it. Other connectors in the same integration
folder keep running.

## What you see

In the run where the pause happens, what you see depends on the call:

- A call that asked you first (by default every call does: see
  [Choose which connector tools ask first](choose-which-connector-tools-ask-first.md)),
  and any call of a tool step, ends as one that broke off without an answer.
  The line under its step reads like "Didn't work: the tool `<tool>` broke off
  without an answer, so it may or may not have done its work." The run then
  waits for you to try the call again or skip it.
- A call that ran without asking, because the connector file's `tools.read`
  list names its tool, gets only "Didn't work." under its step, and the agent
  goes on with the error in place of the tool's answer.

Either way, the call's error is one of these messages, and
`halonic runs show <run> --json` has it in that call's `tool.result`:

```text
The connector "radar" is paused: its code sent a request to <host>, which its permission sheet doesn't list. It starts again once its code changes and the workspace is trusted again.
```

```text
The connector "radar" is paused: the kit refused a request of its code (<code>). It starts again once its code changes and the workspace is trusted again.
```

In a later run, the connector doesn't start, and the command line doesn't
show these messages. In `halonic run`, an agent that uses the connector goes
on without its tools, and stderr says only that the connector couldn't list
its tools, so they are off in this run, and that its integration needs the
sandbox and a trusted workspace to start. A tool step that calls the
connector fails the run; with `--debug`, the run's error says the connector
couldn't list its tools. `halonic doctor` doesn't read pauses. If you see
that line and the sandbox and trust are fine, suspect a pause.

## When the list of pauses can't be read

Pauses of every workspace are kept in one log. If it is damaged, no local
integration starts. MCP, plugin and built-in connectors start as before. The
command line shows the same lines as for a paused connector in a later run.
The message, which it doesn't show yet, names the damaged log, or the
`connector-pauses` folder when a line parses but isn't a pause:

```text
The paused connectors can't be read ("<path>"), so the connector "radar" doesn't start.
```

Halonic can't repair that log
yet, and there is no documented way back. Don't delete it: that would lift
every pause of every workspace.

## Resume it

A pause can't be removed. The only way back is changed code, trusted again:

1. Fix the code so it only calls hosts the permission sheet lists and only
   sends secrets where the sheet allows it. If the code is right and the
   sheet is wrong, change the sheet instead: a changed sheet counts as changed
   code.
2. If the workspace is in git, commit the fix. Runs and `halonic trust` use the
   latest commit, so an uncommitted fix leaves the connector paused.
3. Run `halonic trust` (with `--dir <workspace>` from outside the workspace).
   It lists the integration under Changed. Trust it.

Trusting the same code again does not resume the connector. Only changed
code, trusted again, does.

## See also

- [The permission sheet](../guides/integrations.md#the-permission-sheet)
