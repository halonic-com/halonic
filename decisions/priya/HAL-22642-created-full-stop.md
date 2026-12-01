# Decision: the Open demo toast always ends with a full stop

- Approval: post-merge words check HAL-22638 (finding on #7388), a team wording fix on an approved screen; Liam signs this note with the pull request
- Kind: user-visible
- Task: HAL-22642

## What changes

`workspace.try-sample`: the toast after **Open demo** reads "Created Acme sample." instead of "Created Acme sample", the same form as "Created Acme demo in Documents." and the trust-failure form. The requirement's example gains the full stop; nothing else changes.

## Why

With a place the line is a sentence with a full stop, without one it had none. One form reads consistently whether or not the host names the place.

## Covers

- workspace.try-sample
