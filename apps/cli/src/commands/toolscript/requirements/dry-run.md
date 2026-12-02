# cli.commands.toolscript.dry-run

- Status: active
- Since: unreleased
- Source: HAL-17573; the ToolScript ADR (HAL-17560), 7.4

When `halonic toolscript test <file>` runs on a script that passes the check, the command shall run each of the header's `examples` in the isolate with capabilities that only write down their arguments, list the calls each example made in order, and compare them with the example's `calls`. A secret handle shall show as `<secret>`. It shall send nothing, print "Nothing was sent." and exit with 0 when every example's calls match, and exit with 1 when one differs, a run stops with a reason, or the header has no examples.

## Examples

- Given `examples/acme/tools/sync-release-variables.tool.ts`,
  when the command runs,
  then it lists the two `acme.set-variable@1` calls of its example, prints "Nothing was sent." and exits with 0.
- Given a copy of that script whose example expects another repository,
  when the command runs,
  then the example shows ✕ with both lists, and it exits with 1.
