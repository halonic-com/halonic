# deploy.workspace-errors

- Status: active
- Since: unreleased
- Source: HAL-21958, from the security review of HAL-21373

The deploy shall load the snapshot's files as the snapshot writer does and, when the loader finds an error in any of them, fail with `workspace-has-errors` before it creates anything or writes to the definitions bucket. The failure shall name each error's file, line and code, and never the issue's message or a value from the file. A warning shall not stop the deploy.

Rationale: the loader leaves a file with an error out of what it parsed, but the snapshot uploads every file as it is. A file refused for a pasted key (`value-looks-like-key`, `secret-looks-like-key`) would otherwise reach the user's bucket, key included, and the deploy would go on without it.

## Examples

- Given a workspace whose `providers/gateway.yaml` has a key pasted into `options.apiKey`, when it is deployed, then the deploy fails with `workspace-has-errors`, names `providers/gateway.yaml:5 (value-looks-like-key)` without the key, and makes no Cloudflare call.
- Given a workspace with no errors, when it is deployed, then the deploy goes on.
