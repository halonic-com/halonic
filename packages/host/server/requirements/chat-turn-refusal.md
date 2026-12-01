# server.chat-turn-refusal

- Status: active
- Since: unreleased
- Source: HAL-22613; Liam's approval of #7466 (HAL-22558): a chat turn the engine refuses because Local only changed says why

When the executor refuses a chat turn with a `conflict` error, such as the engine's refusal once Local only changed since it started, the server shall answer it as the start routes answer one: 409 with `code` `conflict`, the error's own message and, when it has one, its `fix`, and record the error in the log. A streamed turn shall send that same body as its error line. Any other failure stays 502 `model_call_failed`.

Rationale: a refusal's sentence is written to be shown and says what to do, such as restart the engine; "The model didn't answer" hides it.

## Examples

- Given an engine that refuses a chat turn because Local only changed since it started,
  when Studio's Try it or a `halonic serve` caller sends the turn,
  then the answer is 409 `conflict` with the refusal's sentence.
- Given a model that fails to answer,
  when the turn is sent,
  then the answer stays 502 `model_call_failed`.
