# server.notice-runs

- Status: active
- Since: unreleased
- Source: HAL-17819 (Notices on the phone, flow-inbox 8.1); plan approved on HAL-22013

The server shall answer `GET /api/notice-runs` for a signed-in caller with `{ "runs": [...], "names": { "routines": {...}, "workflows": {...} }, "budget": {...} }`. `runs` are the summaries of the top-level runs of kind `run` that ended `failed` or `completed`, that a routine started or the budget stopped (`reason: "budget"`), and that started this calendar month (UTC) or in the last 31 days, whichever reaches further back. They are listed newest start first, at most 500, and `"truncated": true` is added when there were more. `names.routines` gives, by key, the name of each routine the listed runs name, and `names.workflows` gives, by `<hubId>/<workflowId>`, the name of each workflow they ran, as the workspace's files say. A routine or workflow whose name the host can't give is left out. When the names can't be read, both are empty, the cause goes to the error log, and the runs are still listed. `budget` gives `monthSpent`, the summed `cost` of every run of kind `run` that started this calendar month (UTC), with no cap, plus the workspace's `currency` and its `monthly` budget when it has one.

The route passes the same sign-in, `Host` and `Origin` checks and daily request ceiling as the other run routes (`server.run-routes`). It needs no trust and changes nothing. Another method on that path answers 404.

Where each person signs in for their own scope (`server.many-users`), `runs` hold only the runs the principal started, and `names` only the routines and workflows of those runs. `monthSpent` is the scope's total, because the budget is the workspace's, and nothing else of another person's runs is in the answer.

Rationale: the Inbox's Notices (failed routine runs and budget stops) must show on a phone, which can't read the run logs or the workspace's files. The month's spend is summed on the server because a busy month has more runs than the list carries.

## Examples

- Given a failed routine run, a finished one, a run started by hand and a test run, when `GET /api/notice-runs` arrives signed in, then it answers the two routine runs.
- Given no session on a server with a password, then `GET /api/notice-runs` answers 401 and nothing is read from the store.
- Given a monthly budget of 50 EUR and runs this month costing 30 and 25, then `budget` is `{ "monthly": 50, "currency": "EUR", "monthSpent": 55 }`.
- Given 600 failed routine runs, then the list answers 500 of them and `"truncated": true`.
- Given Alice and Bob each started a failed routine run in one organisation, when Alice asks, then she gets only her run and her routine's name, and `monthSpent` counts both runs.
