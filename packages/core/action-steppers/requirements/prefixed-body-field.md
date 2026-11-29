# action-steppers.prefixed-body-field

- Status: active
- Since: unreleased
- Source: stream HAL-17488 (user-only action steppers); plan approved by the maintainer on HAL-21183 (29 Nov); task HAL-21183

Where a stepper definition's `call` step has a `prefixed-parameter` body field naming a text or choice parameter and a prefix, the action-steppers package shall give that field the kind `string` in the step's route, with the pattern `^`, the prefix, then the parameter's own pattern without its leading `^`, so the shell accepts only the prefix followed by a value the parameter accepts, and `routesOf` shall throw when the prefix holds anything but letters, digits, `/`, `_` or `-`, or when the named parameter isn't a parameter, is an integer or is optional.

## Examples

- Given a `POST` `call` with the body field `ref`, the prefix `refs/tags/` and the text parameter `tag` with the pattern `^v[0-9]{1,9}-test$`,
  when its routes are built,
  then the route's body holds `ref` as a `string` field with the pattern `^refs/tags/v[0-9]{1,9}-test$`.
- Given the same field naming a choice parameter with the options `main` and `next`,
  when its routes are built,
  then the field's pattern is `^refs/heads/(?:main|next)$`, so the prefix stays in front of both options.
- Given a prefixed field naming the integer parameter `run_id`, or a prefix `refs.tags/`,
  when its routes are built,
  then it throws, naming the step and the field.
