# Decision: the usage banner drops "this month's"; the Inbox plan-limit card uses the short date

- Task: HAL-20632
- Approval: the team decides this on HAL-20632, on Nina's words check of HAL-20021 (team decision, no board card, HAL-2282 rule)
- Kind: user-visible

## What changes

The usage banner reads "You've used 95% of your agent time · It resets on 2 Dec 2026." The Inbox
plan-limit card's reset line reads "It resets on 2 Dec 2026." in all three places, the same style as
the banner. The requirements `account-menu.usage-banner` and `inbox.plan-limit-card` say this, and
their tests follow. No test was weakened or skipped.

## Why

"Your" is plainer than "this month's", and the reset date already says when the period ends. One
date style in the banner and the card looks planned.

## Covers

- account-menu.usage-banner
- inbox.plan-limit-card
