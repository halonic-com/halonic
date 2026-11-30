# action-steppers.check-find

- Status: active
- Since: unreleased
- Source: stream HAL-17488 (user-only action steppers); task HAL-21212; plan D1 (a) with Liam's conditions approved on HAL-22378 (30 Nov)

Where a stepper definition's `check` step has a `find`, the action-steppers package shall accept it only as 1 to 4 top-level field names (a letter, then letters, digits or `_`), each with a constant text of 1 to 100 characters without `{`, `}` or a hidden character, a whole number or a boolean, so it never holds a placeholder, and `routesOf` shall write it on the check's `GET` route and throw, naming the step, for any other `find`. When the answer is a list, the check shall keep its fields from the first item that is an object whose own top-level fields equal every `find` value, compared strictly; when the answer isn't a list or no item matches, the check shall keep nothing, and `checkStepGate` shall then stop the stepper before the next step with the reason of the check's first `requires` rule. `findListItem` and the shell's `find_item` shall take the same cases from `src/golden/check-find-cases.json`, so the two can't drift apart.

A `find` picks an item by the fields the list's answer shows. GitHub's list of a repository's rulesets doesn't show a ruleset's conditions, so a check of it proves that a ruleset of that name was saved and is active, not which branches it covers.

## Examples

- Given a list of three rulesets and the `find` `{ name: "main", target: "branch" }`,
  when the item is found,
  then it is the first ruleset with both values, and the check keeps its `enforcement`.
- Given a list where no item has `name` `main`, an empty list, or an object instead of a list,
  when the item is found,
  then there is none, and the check keeps nothing.
- Given the `find` `{ id: 7 }` and an item whose `id` is the text `"7"`,
  when the item is found,
  then there is none.
- Given a `find` with no field, five fields, the name `conditions.ref_name` or `0`, or the value `null`, `{repo}`, `1.5`, a list or an object,
  when `routesOf` builds its routes,
  then it throws, naming the step.
- Given a check with `find` that kept nothing and requires `enforcement` to be `active`,
  when the gate is asked about the next step,
  then it refuses with that rule's reason.
