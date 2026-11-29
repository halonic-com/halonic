# cli.commands.tokens.check

- Status: active
- Since: unreleased
- Source: HAL-17826; board-approved scope on HAL-3191 (plan step 1); `workspace.tokens`

The `halonic tokens list` command shall print every token in the workspace's `tokens.yaml` with its next due date, soonest first, and `halonic tokens check` only the tokens due within 30 days, marking those due within 7 days, or past, as needing review. `tokens check` shall exit 1 when a token needs review, and 0 otherwise. With `--json` both shall add `tokens`, each token's metadata with its due date, reason, days left and level. When `tokens.yaml` holds a secret-shaped value, both shall refuse it with exit 2, naming the place and the kind of secret, never its text.

## Examples

- Given the acme example on 2026-11-29, whose `support-mailbox` is due for review on 2026-12-01,
  when `halonic tokens check --dir examples/acme` is run,
  then it lists `support-mailbox` as needing review and exits 1.
- Given a `tokens.yaml` whose purpose is a GitHub token's value,
  when `halonic tokens list` is run,
  then it exits 2 and its output doesn't hold the value.
