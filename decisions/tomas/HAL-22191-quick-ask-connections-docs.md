# Decision: `quick-ask.box` points to `quick-ask.messenger` for the Messenger buttons

- Approval: HAL-22191 (docs fixes from the docs check on HAL-19155); the package owner (Liam) approves
  this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:sXgwpK1QdMEk5z2+QP94+sdycHdurUp671KbPdSKbj0g82Gn60tISKqfe/ajm6QWC5KXQ/u+v/AO76Mpk7XvAA==

## What changes

`quick-ask.box` gets one sentence: when the answer holds a card, `quick-ask.messenger` adds **Open
in Messenger** next to **Copy** and **Answer in Messenger** under the card. It is a pointer only; the
behaviour is the one `quick-ask.messenger` already requires and the code already has.

## Why

The docs check found that `quick-ask.box` read as if Copy and the card's question were all the box
shows, which no longer matches the box. A pointer keeps the Messenger rules in one requirement.

## Covers

- quick-ask.box
