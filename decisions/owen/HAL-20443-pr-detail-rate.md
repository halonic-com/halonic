# Decision: a phone's pull request detail reads count against its reactions reads

- Task: HAL-20443
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-20443 (Julian's finding on #6772; the task leaves the fix to the owner, Julian signs)
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:T5+lxRIqEGCy9mlgT9k2/jGyvNBal402nA6/40RbCrF+Jtaooltg0Pjcz/F1s2z8NDX5MKXj92B9cZsU3rTWDw==

## What changes

- `remote-gateway.messaging-allow-list`: the list of rated phone calls now
  names a `team-read` of one `pull-request`, which counts against the paired
  phone's reactions reads; one over the rate is refused with `rate-limited`
  before the pull request is read. One example is added.
- `agent-host.gateway-phone-messaging`: the 30-a-minute reactions rate now
  says it includes reads of one pull request. The number doesn't change.

No test is skipped, weakened or deleted, and no requirement is retired. New
test: the pull request read over the rate.

## Why

The host doesn't cache the pull request detail: each read sends Paperclip a
`pullRequestDetail`. Unrated, a stolen phone could make one Paperclip request
per round trip with the board's key. This corrects #6772's note, which called
reactions the only phone read not served from the hub's cache.
Sharing the reactions kind (30 a minute) caps both reads without a new number;
no phone screen reads a pull request yet, so it can't eat into a chat's
reactions today. When a screen does, a kind of its own or a hub cache can
replace this.

## Covers

- remote-gateway.messaging-allow-list
- agent-host.gateway-phone-messaging
