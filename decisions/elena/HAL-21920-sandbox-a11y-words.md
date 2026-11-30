# Decision: the run header's close button is named "Close run"

- Approval: HAL-21920 (words and a11y check HAL-21918; the copy is approved on the task)
- Kind: user-visible

The open run's ✕ button was heard as "Close the run". It is now "Close run", the name the
Workflows run card gives the same action and the form of the kit's other close names ("Close step",
"Close activity", "Close find"). The requirement's sentence and its example say the new name, and so
does the installed-app click test's Runs step, which presses the button by that name; the behaviour
doesn't change.

## Covers

- runs.list-column
- studio-click-test.runs-list-column
