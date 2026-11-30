# action-steppers.kept-placeholders

- Status: active
- Since: unreleased
- Source: stream HAL-17488 (user-only action steppers); the maintainer's plan approval on HAL-21193 (30 Nov), with points 1 to 5; Julian's security review of #6974 on head `8b2e37b`; task HAL-21193

Where a stepper definition's `call` step has `kept` names, each naming an earlier step, one of that step's fields and a pattern, `routesOf` shall write them on the step's route as `keptPlaceholders`, leave them out of the route's `placeholders`, let the step's target name them, and give each the source check's `requires` rules with `equals` (as `equals`) and `equalsKept` (as `equalsKept`), so the shell can refuse a kept value whose own answer broke them. `routesOf` shall throw, naming the step and the name, when the source isn't an earlier `check` or `call` step of the same definition, the source doesn't keep that field, the name is also a parameter or isn't in the step's path or target, or the pattern isn't anchored (`^…$`) or doesn't parse. It shall throw the same way for a check's `requires` rule with `equalsKept` that names no field an earlier `check` or `call` keeps.

Where a `check` step has a list `pick`, `routesOf` shall write its list, field and placeholder on the step's route, and shall throw when the list isn't a plain name, the field isn't one the check keeps, the placeholder isn't a parameter (the route's placeholders hold it, though the path needn't name it) or the pick has no reason.

## Examples

- Given an `irreversible` definition whose step 1 creates a repository and keeps `id` and `owner.id`, whose step 2 checks `GET /user/installations?per_page=100` with a pick of the installation whose `id` is `{installation_id}`, keeping `id`, `app_id` and `account.id`, and requiring `app_id` to equal `12345` and `account.id` to equal step 1's `owner.id`, and whose step 3 is `PUT /user/installations/{installation}/repositories/{repository_id}` with `installation` from step 2's `id` and `repository_id` from step 1's `id`,
  when `routesOf` builds its routes,
  then step 3's route has no `placeholders`, and its `keptPlaceholders` hold `installation` with step 2's `id`, `equals` `{ app_id: 12345 }` and `equalsKept` `{ "account.id": step 1's owner.id }`, and `repository_id` with step 1's `id`.
- Given a kept name from step 3 in step 3, from a guided step, from a field the source doesn't keep, named like a parameter, used in neither the path nor the target, or with the pattern `[0-9]+`,
  when `routesOf` builds its routes,
  then it throws, naming the step and the name.
- Given a check with a pick over a field it doesn't keep, or a placeholder that isn't a parameter,
  when `routesOf` builds its routes,
  then it throws, naming the step.
