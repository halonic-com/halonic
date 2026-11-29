# remote-gateway.messaging-allow-list

- Status: active
- Since: unreleased
- Source: architecture note section 2.3 on HAL-17511 (Julian's P1, P2 and P5, HAL-17540); plan approved on HAL-18874

The remote gateway shall serve a phone's Inbox, Messenger and team-status messages only through a dispatcher table from each version 4 message type to one member of the host's `PhoneMessaging` view, and shall reach the host's agent ports through nothing else. It shall close the connection with `malformed` on any other type, a port member's name included, before anything is called. When the host gives it no view, it shall refuse every version 4 message with `not-supported`. It shall answer an inbox item only after reading the item again from the view: an unknown item gets `not-found`, a `risky` one gets `not-allowed-remotely` unless the person's "Let phones answer risky approvals" switch is on when the answer comes, and an item whose source is offline or signed out gets `offline` or `signed-out` without the answer reaching the provider. It shall refuse a `msg-send` whose `to` names anyone outside the conversation with `not-allowed-from-phone` before the provider is called, and send with no attachments. These phone calls shall count against the paired phone's rate, and over that rate shall get `rate-limited` before the provider is called: a search against searches; a send, an answer to an inbox item and a reaction against sends, a reaction before its messages are read; a read of a conversation's reactions and a `team-read` of one `pull-request` against reactions reads; and a read of a conversation's messages against messages reads. Each refusal shall have its own code; a port's `offline`, `signed-out`, `not-found` and `not-supported` reach the phone as that code.

## Examples

- Given a connected phone,
  when it sends a message whose type is `startChannel`, `agentSpend` or any port member's name,
  then the connection closes with `malformed` and the view is never called.
- Given an inbox item whose source is offline,
  when the phone answers it,
  then it gets `offline` and the provider's `answer` is never called.
- Given a `risky` item and the switch off,
  when the phone answers it,
  then it gets `not-allowed-remotely`.
- Given a channel of Ada and Bo,
  when the phone sends to Cy,
  then it gets `not-allowed-from-phone` and nothing is sent.
- Given a phone that used up its searches,
  when it searches again,
  then it gets `rate-limited` and the search isn't made.
- Given a phone that used up its messages reads,
  when it opens a chat,
  then it gets `rate-limited` and the messages aren't read.
- Given a phone that used up its sends,
  when it reacts to a message or answers an inbox item,
  then it gets `rate-limited` and neither the messages read nor the answer is made.
- Given a phone that used up its reactions reads,
  when it reads one pull request,
  then it gets `rate-limited` and the pull request isn't read.
