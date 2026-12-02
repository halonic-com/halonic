# Decision: the icon rail's facts count the agents' cards among what waits

- Approval: HAL-20787
- Kind: user-visible
- Task: HAL-20787

`studio.folder-facts` counts the Inbox's own items and the agents' open cards together, as
`inbox.one-count` does.

## Covers

- `studio.folder-facts`

## What changes

- The requirement's last sentence ("count the agents' cards only once HAL-20787 does it") is
  replaced by the count itself, and an example shows an agent's card alone makes one item wait.

## Why

Rail flows line 15 says the Inbox entry shows while at least one Inbox item waits, so a waiting
question is never hidden. An agent's card alone must show it.
