# paperclip.merge-control-github-limits

- Status: active
- Since: unreleased
- Source: HAL-18132; Liam's review of #7430 and Julian's of #7460 (the budget counts REST and GraphQL apart, and a write GitHub's limit refuses degrades the pass, but the requirement texts didn't say so)

The merge control pass shall count each token's own hourly budget for REST and for GraphQL apart, so a token may make up to twice its configured budget in an hour, one budget per pool.

If GitHub's limit refuses a read or a write (a 429; a 403 with `retry-after`, a "secondary rate limit" or "rate limit exceeded" message, or `x-ratelimit-remaining: 0`; or a GraphQL answer of 200 with a rate-limit error), then the pass shall end with a degraded result instead of an error, send no further write, and record each write it didn't send as failed with GitHub's limit as the reason.

If GitHub's limit refuses an enqueue, then merge control shall not count it as a refusal of that pull request, and shall try it again on a later pass on the same head.

When GitHub names a `retry-after`, the next pass shall wait that long, and never more than 60 minutes, whatever value the header holds.

## Examples

- Given GitHub answers an enqueue with 200 and "API rate limit exceeded",
  when the pass ends,
  then it degrades, the summary names no refused enqueue, and a later pass sends the enqueue again.
- Given GitHub answers a write with 403, "API rate limit exceeded" and `x-ratelimit-remaining: 0`, without `retry-after`,
  when the pass sends it,
  then the pass sends no further write.
- Given GitHub answers a GraphQL read with 200, a secondary rate limit error and `retry-after: 30`,
  when the pass reads,
  then GitHub allows the next read 30 seconds later, not at the GraphQL reset.
- Given GitHub answers with `retry-after: 1e300`,
  when the pass reads or writes,
  then the next pass waits at most 60 minutes and the pass doesn't fail.
