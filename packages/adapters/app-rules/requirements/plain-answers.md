# app-rules.plain-answers

- Status: active
- Since: unreleased
- Source: HAL-21575; design note `decisions/liam/HAL-21552-app-rules-design.md`, section 2

When a caller asks a rule, the adapter shall answer either the rule's value (`ok`) or a refusal
(`refused`, with a `kind` and a `message`), and never part of a value. If the request is malformed or
longer than the module's input buffer, then the answer shall be a `bad_request` refusal and nothing
shall be written to the module's memory. If the module answers anything else, then the adapter shall
throw `AppRulesError`. If the module traps, then the adapter shall throw the trap and make a new
instance for the next call.

## Examples

- Given an unknown rule or args of the wrong shape, then the answer is a `bad_request` refusal.
- Given a request longer than the input buffer, then the answer is a `bad_request` refusal.
- Given a module that answers text that isn't JSON, or JSON that is neither `ok` nor `refused`,
  then the call throws `AppRulesError`.
- Given an instance that traps, then the call throws, and the next call runs on a new instance.
