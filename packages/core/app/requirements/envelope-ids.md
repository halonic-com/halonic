# app.envelope-ids

- Status: active
- Since: unreleased
- Source: HAL-21561 (Julian's review of #7231 and #7249: ids must not repeat after a reopen)

Where the host passes an `openId` when it opens a workspace, the workspace's event envelope ids shall start with `<location>#<openId>:` followed by the envelope's `seq`, so ids of two openings with different `openId`s never repeat, even when the workspace was closed and opened again. Where no `openId` is passed, the ids shall start with `<location>:` as before.

## Examples

- Given the workspace `acme` opened with the `openId` `first`, sending one event and closed, then opened with `second` and sending one event, when a subscriber collects the ids, then they are `acme#first:1`, `acme#first:2` (the closing event), `acme#second:1` and `acme#second:2`.
- Given a workspace opened through `openWorkspace` with the `openId` `o1`, when an event is sent, then its envelope id is `<location>#o1:1`.
- Given a workspace opened without an `openId`, when an event is sent, then its envelope id is `<location>:1`.
