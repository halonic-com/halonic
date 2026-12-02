# cli.commands.toolscript.build

- Status: active
- Since: unreleased
- Source: HAL-17573; the ToolScript ADR (HAL-17560), 1.4

When `halonic toolscript build <file>` runs on a script that passes the check, the command shall write the artifact (header, code, source hash, code hash and profile version) as JSON to `--out`, by default next to the script with `.artifact.json` in place of `.tool.ts`, and print its code hash. When the script fails the check, it shall write nothing, print the problems as `check` does and exit with 1.

## Examples

- Given `examples/acme/tools/sync-release-variables.tool.ts`,
  when `halonic toolscript build --out out.json` runs on it,
  then `out.json` holds an artifact with the header's id, and the command exits with 0.
- Given `examples/acme/tools/bad-eval.tool.ts`,
  when the command runs,
  then no file is written, it prints the P4 problem and exits with 1.
