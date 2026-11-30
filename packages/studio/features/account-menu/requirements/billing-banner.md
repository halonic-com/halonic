# account-menu.billing-banner

- Status: active
- Since: unreleased
- Source: HAL-22118 (S4-16 PR 3, plan approved by Liam on HAL-14182); board 10, round 5 (HAL-13521); words from flows C2, C3 and C6 (HAL-13563); the button decided with the design on HAL-19064

Where the app provides the account menu host and the signed-in customer's facts carry a `billing`
state (`server.account-menu`), the Account Menu feature shall show one banner under the top bar for
that state, Cloud having already picked one in its order (payment failed, then trial ends, then no
plan). The day shall be the state's `until` in UTC, in the usage banner's style, such as "2 Dec 2026".

- **Payment failed** (`payment_failed`): an amber banner, "**Your payment for {Plan} didn't go
  through**" ("your plan" without a plan's name), then "Update your card by {day} to keep your full
  plan. Until then you have less usage.", and **Update card**, which opens the answer's
  `billingUrl`. It shall have no close button: it stays while the payment is due.
- **Trial ends** (`trial_ends`): a quiet banner, "**Your trial ends on {day}**", **Manage plan**,
  which opens the answer's `planUrl`, and a close button named "Close". Closing it shall be
  remembered on this device by the trial's `until`, so a new `until` brings it back. Focus shall move
  to the shown page's heading.
- **No plan** (`no_plan`): a quiet banner, "**You don't have a plan right now**", then "Choose a plan
  to start runs. Your runs and files stay until {day}.", **Choose a plan**, which opens the answer's
  `plansUrl`, and **Export my data**, which opens its `exportUrl`. It shall have no close button.

Every button shall open its address through the host, like the account menu's. The banner shall only
read the state: it never decides what a run may do. Without a host, while the facts load, when the
host can't answer or has no menu, with a `billing` of `null` or an `until` that isn't a time, and once
the customer signed out, the feature shall show no billing banner.

## Examples

- Given `billing: { state: "payment_failed", until: "2026-12-09T00:00:00Z" }` on the Pro plan,
  when the served Studio opens,
  then the banner reads "Your payment for Pro didn't go through", **Update card** opens
  `<account>#billing`, and there is no close button.
- Given the customer closed the trial's banner for `until` 9 Dec 2026,
  when the served Studio opens again with the same `until`, then there is no banner;
  with an `until` of 16 Dec 2026, there is one again.
