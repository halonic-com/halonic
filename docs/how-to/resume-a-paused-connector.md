# Resume a paused connector

A local integration is paused when its code does something its permission
sheet (`integration.yaml`) doesn't allow. Two things pause it:

- a request to a host the sheet doesn't list;
- a secret sent where the sheet doesn't allow it.

The call that broke the rule fails. The connector then doesn't run again, in
this run or in a later one, until you resume it. Other connectors in the same
integration folder keep running.

## What you see

Every start of the paused connector fails with:

```text
The connector "radar" is paused
```

The error has the reason `connector-paused`. Nothing starts.

If Halonic can't read the list of pauses, no connector starts, and the
message names the damaged file:

```text
The paused connectors can't be read (<file>)
```

The error then has the reason `pause-unreadable`.

## Resume it

Change the code, then trust the workspace again:

1. Fix the code so it only calls hosts the permission sheet lists and only
   sends secrets where the sheet allows it. If the code is right and the
   sheet is wrong, change the sheet instead.
2. Open the workspace and trust it again when Halonic asks.

Trusting the same code again does not resume the connector. Only changed
code, trusted again, does.

## Remove the pause instead

You can also remove the connector's pause. Pauses are kept in the
`connector-pauses` folder of your profile, apart from the trust record.
Removing a connector's pause resumes it for every version of its code in that
workspace. It leaves every other connector's pause alone.

Remove a pause only when you know why it happened. The pause is there because
the code did something you hadn't approved.

## See also

- [The permission sheet](../guides/integrations.md#the-permission-sheet)
