# cli.commands.toolscript.check

- Status: active
- Since: unreleased
- Source: HAL-17573; the ToolScript ADR (HAL-17560), 1.3

When `halonic toolscript check <file>` runs on a `*.tool.ts` file that breaks the ToolScript profile or whose header is refused, the command shall print each problem with its line and column in the words of the checker, such as `P4: eval is not allowed in a ToolScript`, and exit with 1. When the file follows the profile, it shall print a ✓ line and exit with 0. The risk of each capability in `uses` comes from the shipped catalog and from the file given with `--registry`.

## Examples

- Given `examples/acme/tools/bad-eval.tool.ts`,
  when `halonic toolscript check` runs on it,
  then it prints `P4: eval is not allowed in a ToolScript` and exits with 1.
- Given `examples/acme/tools/sync-release-variables.tool.ts` and the `--registry` file next to it,
  when the command runs,
  then it prints a ✓ line and exits with 0.
