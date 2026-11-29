# Decision: a phone's messages reads, reactions and answers count against its rate

- Approval: Paperclip task HAL-20736 (Julian's finding on #6855, HAL-20443); Julian signs this note
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:KAS3AYe8AnB6EMHMHATV6Hq3mk0JS54zZ57+rsjLm7tLsYrjw8mzCSB8nEL56T1nIZsUOZLcoX6th7RMeVaTBQ==

The phone rate exists so a stolen phone can't turn the board key into a burst of Paperclip calls. Three phone calls reached Paperclip on every call without counting, and this change rates them: a read of a conversation's messages (a live `listComments`, not served from the hub's cache), the message check before a reaction, and an answer to an inbox item.

- A messages read gets a kind of its own, `messages`, at 60 a minute: it is the phone's most frequent read (each chat open, each change of the open chat, each older page), so it must not eat into searches or sends.
- A reaction takes from the send rate before it reads the conversation's messages, so a phone over its sends costs no Paperclip call.
- An answer counts against sends, after the gateway's checks and before the provider's `answer`: it is a Paperclip write like a send.
- A reaction on a message the conversation doesn't hold now uses up a send, and a view without reactions gets `not-supported` before the message check.
- The requirement names the calls it rates and the rate each counts against. The team-status read of a pull request's detail still reaches Paperclip on every call, uncached and unrated, until HAL-20443.

## Covers

- remote-gateway.messaging-allow-list
- agent-host.gateway-phone-messaging
