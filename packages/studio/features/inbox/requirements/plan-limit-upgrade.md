# inbox.plan-limit-upgrade

- Status: active
- Since: unreleased
- Source: HAL-22119 (S4-16 PR 4), Elena's plan on HAL-14182 approved by Liam on 26 Nov, the unit table confirmed by Julian on HAL-19059; flow C3 (HAL-12484, revision 7) with Sofia's words (HAL-13563); builds on `inbox.plan-limit-card`, `app.run-plan-stop` and `server.account-menu`

Where the Studio has an account menu (a served Studio with Cloud sign-in) and a run waits at a limit a bigger plan raises, the card of `inbox.plan-limit-card` shall have **Upgrade**, which opens Choose a plan: the account menu's `plansUrl` (`<account>/plans?from=app`, built by the server from the `account` claim alone) with `for` added from one fixed table of the stop's code: `plan.cost` gives `for=cost`, `plan.harnessMinutes` gives `for=harnessMinutes`, and `plan.concurrency` gives no `for`. A code not in the table shall give no **Upgrade**. `for` shall only ever be a value from that table, and nothing else from the run, its stop or the customer shall reach the address: no plan id, no plan name, no address.

- A bigger plan raises a unit's limit when the stop's `canUpgrade` is true; it never does for a member's share. Where it doesn't, or the Studio has no account menu, the card shall have no **Upgrade**.
- When the account menu's plan, read again when the window comes back, is no longer the plan the stop recorded (`planName`), the card shall read "Ready to continue" with the line "You can continue this run now · Your new plan has room for it.", and shall have no **Upgrade**. When either plan name is missing, the card shall read as the stop.

Rationale: the customer upgrades where the limit stops them, and Choose a plan preselects the plan that raises that limit. The address comes only from the server's `account` claim and a fixed table, so a run or a limit's detail, which a workflow can shape, can never send the customer to another page.

## Examples

- Given a served Studio whose `plansUrl` is `https://account.acme.example/prod_acme/plans?from=app` and a run waiting at `plan.harnessMinutes` with `canUpgrade` true,
  when **Upgrade** is pressed,
  then `https://account.acme.example/prod_acme/plans?from=app&for=harnessMinutes` opens.
- Given that run with `planId` "https://evil.example" and `planName` "https://evil.example/plans" in its stop's detail,
  when **Upgrade** is pressed,
  then the same address opens.
- Given a run waiting at `plan.tokens` with `canUpgrade` true,
  when its item opens,
  then the card has no **Upgrade**.
- Given a run that stopped on "Starter" and an account menu that now says "Pro",
  when its item opens,
  then the card reads "Ready to continue" and "You can continue this run now · Your new plan has room for it.", with **Continue the run** and no **Upgrade**.
