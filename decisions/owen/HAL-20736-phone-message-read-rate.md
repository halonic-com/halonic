# Decision: a phone's messages reads, reactions and answers count against its rate

- Approval: Paperclip task HAL-20736 (Julian's finding on #6855, HAL-20443); Julian signs this note
- Kind: internal

The phone rate exists so a stolen phone can't turn the board key into a burst of Paperclip calls. Three phone calls still reached Paperclip on every call without counting: a read of a conversation's messages (a live `listComments`, not served from the hub's cache), the message check before a reaction, and an answer to an inbox item.

- A messages read gets a kind of its own, `messages`, at 60 a minute: it is the phone's most frequent read (each chat open, each change of the open chat, each older page), so it must not eat into searches or sends.
- A reaction takes from the send rate before it reads the conversation's messages, so a phone over its sends costs no Paperclip call.
- An answer counts against sends, after the gateway's checks and before the provider's `answer`: it is a Paperclip write like a send.
- The requirement now names each phone call that reaches Paperclip without the hub's cache and the rate it counts against.

## Covers

- remote-gateway.messaging-allow-list
- agent-host.gateway-phone-messaging
