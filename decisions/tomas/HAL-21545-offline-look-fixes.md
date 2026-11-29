# Decision: quick ask's picker shows Offline with an amber dot, and the lost line stands alone

- Approval: Noah's look check of #7081 on HAL-21545 asked for these three changes; Liam approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:SW2hM+rEEYVpvjf5ujD0dwd8uG2clRGEBTJp37781HUtuzZDT/FHjhI/Sd2KOJh5aPpVJslixpI3P/ipnIzbBA==
- Task: HAL-21545, the look check of the offline states built in #7081 (HAL-19522)

## What changes

`quick-ask.offline` (still unreleased) changes in two places:

- The agent picker shows "Offline" with a still amber dot (`bg-attention-fill`) in place of what
  the agent is doing, instead of "Offline" in amber text. The word is muted like Working and Idle.
- The lost-connection line shows alone: "You can close this. The answer comes to your chat with
  {agent}." is left out while it shows, and comes back with the working line.

The lost line's dot also stays on the first line when the words wrap. That is a look fix with no
change to the requirement.

## Why

The look check measured "Offline" in `text-attention` at 4.28:1 on the picker row in use in light,
below the 4.5:1 small text needs, and that row is the first thing shown when the picked agent is
offline. A dot with muted text (6.79:1) matches the other two offline states. The can-close line
said the same as the lost line a second time; the design (HAL-19384) shows the lost line alone.

The quick-ask README's "The box's states" says the same. No test was weakened. The picker test now
looks for the dot and the muted word instead of the amber text, and the lost-line test also checks
that the can-close line is gone and comes back.

## Covers

- quick-ask.offline
- packages/studio/features/quick-ask/src/ui/ask-box-offline.test.tsx
