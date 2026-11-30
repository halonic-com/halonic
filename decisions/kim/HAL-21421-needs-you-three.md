# Decision: Home's Needs you shows at most three rows on a computer too

- Task: HAL-21421
- Approval: HAL-21406 (Sofia's flow check: "Decided: apply the cap on desktop too")
- Kind: user-visible

Home's Needs you capped at three rows only on a phone. On a computer it listed every waiting item.
It now shows the first three rows on both, then **See all N in Inbox** when more wait, which opens
the Inbox. Rail flows line 26 (HAL-20673) already said so. The requirement `inbox.home` changes to
match; no test is weakened or skipped.

## Covers

- inbox.home
