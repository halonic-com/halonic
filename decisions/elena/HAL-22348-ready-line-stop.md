# Decision: the plan-limit card's ready line ends its first sentence with a full stop

- Task: HAL-22348
- Approval: team decision on HAL-22357 (Chief, answering for Sofia: follow C3; if C3 draws two lines, a full stop in the one-line text); Liam reviews the pull request and signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:QI4L27Sq+5exNZ99N373ITS0ig/7AE2YY0DKa2qdZbDrpsz2UHuvLFhwRtJVQW+m19u3kDUCnKze6R+B9XN0CQ==

## What changes

After an upgrade, the plan-limit card's line reads "You can continue this run now. Your new plan has room for it." instead of "You can continue this run now · Your new plan has room for it.". The `inbox.plan-limit-upgrade` requirement's clause and example change to the same words, and so does the one test that quotes them. No test was weakened or skipped.

## Why

Sofia's words and accessibility check (HAL-22344) found the middle dot reads like a typo in body text, and screen readers may say "dot". Flow C3 (HAL-12484) writes every message as "**line 1** · line 2": the dot is the flow's notation for two lines, not a character to draw. The card shows the words as one line under its "Ready to continue" title, so the first line ends in a full stop.

## Covers

- inbox.plan-limit-upgrade
