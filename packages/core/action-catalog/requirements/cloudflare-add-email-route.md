# action-catalog.cloudflare-add-email-route

- Status: active
- Since: unreleased
- Source: stream HAL-17488 (user-only action steppers); plan on HAL-17530 (decision 4, PR 11c), approved on HAL-20239; task HAL-20737

When a request names `cloudflare.add-email-route@1` with a Cloudflare `accountId`, a `zone`, a `local` part and a destination as its `destinationUser` and `destinationDomain`, the action-catalog package shall offer only `guided` steps that open `https://dash.cloudflare.com/{accountId}/{zone}/email/routing/routes` with numbered instructions that stop unless the destination is already listed as verified, and otherwise forward `{local}@{zone}` to it, ask for no secret, preview them in one sentence that names both addresses and says Halonic can't check it, and give a manual guide, built by the stepper's own manual guide from the same definition, that is a numbered list holding that address.

## Examples

- Given the parameters of the `acme` examples in the tests,
  when the manual guide is built,
  then its first numbered line is `1. Open https://dash.cloudflare.com/0123456789abcdef0123456789abcdef/acme.example/email/routing/routes` and every following instruction is numbered.
- Given a `local` part holding `@`, a destination user with a capital letter, or a parameter with a path trick or an undeclared key,
  when the parameters are parsed,
  then they are refused.
