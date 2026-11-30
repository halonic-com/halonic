# format.tool-unknown-action

- Status: active
- Since: unreleased
- Source: HAL-18193

When a tool file's `action.run` names no action Halonic has, or is missing, the format shall refuse it with `invalid_value` at `action.run` and a sentence that lists the actions a tool can use, instead of the schema library's text:

- "<run> isn't an action Halonic has. A tool can use …" when the value is shaped like an action name (two words joined by a dot) and not shaped like a key;
- "This isn't an action Halonic has. A tool can use …" for any other value, so a value that may hold a key is never repeated;
- "This action has no run. A tool can use …" when `run` is missing.

## Examples

- Given `run: shell.run`, when it is parsed, then it fails with `invalid_value` at `action.run`, and the message starts with "shell.run isn't an action Halonic has." and lists the actions.
- Given an Anthropic key as `run`, when it is parsed, then the message starts with "This isn't an action Halonic has." and doesn't hold the key.
- Given a lowercase key followed by `.run` as `run`, when it is parsed, then the message doesn't hold the key.
- Given an action without `run`, when it is parsed, then the message starts with "This action has no run."
