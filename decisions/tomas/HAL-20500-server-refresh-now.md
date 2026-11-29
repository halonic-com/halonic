# Decision: a paired server reads Paperclip again before a confirmed risky answer

- Approval: /HAL/issues/HAL-21433 (plan for HAL-20500 part A, approved by Liam with four additions)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:qnJI5fAhyUVq5MIwh3T8Hs424bkg+0Gi73UDp/RM+dobENrmkJlgnwIW461VJlvQG0IoVewoVsffH96JWDdTAQ==

`agent-host.risky-answer-confirm` reads an item's source again before a risky
item's ask and every confirmed send. On a paired server that read reached only
the server's poll-loop copy, so a hire an agent resubmitted with new variables
after the server's last poll could be approved unseen. The requirement named
this follow-up.

- `server.messaging-routes` gains `POST /api/messaging/refresh-now`: a poll
  that starts after the request, owns its generation so list reads wait for
  it, answers 502 and keeps nothing when its refresh or inbox read fails, and
  serves the requests that come while it runs with one poll after it. It
  counts against the write limit.
- `server.messaging-client` gains `refreshNow`, which throws on 401, any
  refusal and no answer.
- `agent-host.risky-answer-confirm` drops the follow-up sentence and says the
  item after the fresh read comes from the sources, never the cache, with only
  the port's fields, and that on a paired server that read is `refresh-now`.

`messaging-session.test.ts` and `messaging-client-contract.test.ts` give the
ports they build a `refreshNow`; every `expect` in them stays, and the session
tests also check `refresh-now`.

Nothing a user sees changes. A desktop paired with a server that predates the
route gets 502 on a confirmed risky send until the server is updated: it fails
closed rather than approve from the old copy.

## Covers

- agent-host.risky-answer-confirm
