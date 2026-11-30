# cli.commands.serve.notice-facts

- Status: active
- Since: unreleased
- Source: HAL-17819 (Notices on the phone); `server.notice-runs`

The `halonic serve` command shall give the server the served workspace's routine and workflow names and its budget, as the files of the live version say, read again at every request, so `GET /api/notice-runs` can name each listed run and say whether the month's budget is used up: a routine's name by its key (the `trigger.routineId` of its runs), a hub's workflow's name by its id, the `budget.monthly` of `workspace.yaml` when it has one, and its `budget.currency`, `EUR` when it gives none.

## Examples

- Given Acme's routine `check` in hub `support`, named Check, then its key `support/check` is named "Check", and a key the workspace has no routine for has no name.
- Given `workspace.yaml` with `budget: { monthly: 50, currency: USD }`, then the server is given a monthly budget of 50 in USD; without a budget, none, in EUR.
