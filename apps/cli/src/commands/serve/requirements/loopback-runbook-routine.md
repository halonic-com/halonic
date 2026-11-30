# cli.commands.serve.loopback-runbook-routine

- Status: active
- Since: unreleased
- Source: HAL-19129 (the real run of the runbook on HAL-19113: its routine failed at a rule step); HAL-18502; `cli.commands.serve.loopback-runbook`

The workflow of the server engine runbook's test routine (`docs/guides/server-engine.md`, step 5), written as the runbook gives its files, shall run to `completed` under `halonic serve` with no model call.

Rationale: the runbook's last check reads the routine's runs; a step type `serve` can't run fails every run, and a test of the runbook's text alone doesn't see that.

## Examples

- Given the runbook's 5 workspace files, when `serve` runs `serve-check`, then the run completes and its events hold no model call.
- Given a runbook edit that adds a step type `serve` can't run, then the test fails.
