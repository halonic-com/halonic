# cli.commands.toolscript.guide

- Status: active
- Since: unreleased
- Source: HAL-17573; the ToolScript ADR (HAL-17560), 1.1 and 7.4

When `halonic toolscript guide <file>` runs on a script that passes the check, the command shall print the manual guide made from its header alone: the title, the intro (the header's `guide.intro`, else its summary), the risk, the inputs to have ready with a secret input named and never given a value, and the numbered steps, one for each capability in `uses` or each block in `steps`, with its `touches` and the header's `guide.perStep` wording. An `{input.x}` in the text reads `<x>`. It shall exit with 0, and with 1 and the problems when the script fails the check.

## Examples

- Given `examples/acme/tools/sync-release-variables.tool.ts`,
  when the command runs,
  then it prints "1. acme.set-variable@1 (repo: <repos[]>, name: <name>): Set <name> on <repos[]>." under "Do these steps in order, signed in with your own account:".
