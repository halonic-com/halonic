# app.boundary

- Status: active
- Since: unreleased
- Source: HAL-21561 (board item 3 of HAL-21548: plain data at the app boundary, versioned)

The app boundary shall exchange only plain data: a value that survives `structuredClone` and JSON unchanged. When a client sends a command as a message `{ id, command, args }`, the command bus shall answer with a reply carrying the same `id` and either `ok: true` with the result or `ok: false` with the error's `name` and `message`, and the reply shall never reject. If the handler throws, the command is unknown, or the result is not plain data, then the reply shall have `ok: false`. When an event is sent, the event bus shall deliver it to every stream subscriber as an envelope `{ id, seq, event, payload }`, where `seq` counts the bus's events from 1 without gaps and `id` is unique across open workspaces. The boundary's messages shall be defined once, and `spec/app.schema.json` shall be generated from that definition with `$id` `https://halonic.com/spec/app/v<N>.schema.json`; if the committed file differs from the generated one, then the package's tests shall fail. In the package's tests, each command result and event payload shall be plain data, or the test that produced it shall fail.

## Examples

- Given `{ items: [{ id: "a" }] }`, when it is checked, then it is plain data; given `{ at: new Date() }`, then the check names `$.at` as a `Date`.
- Given a handler for `greet` that returns `Hello <name>`, when the message `{ id: "1", command: "greet", args: "Ada" }` is called, then the reply is `{ id: "1", ok: true, result: "Hello Ada" }`.
- Given no handler for `save`, when `{ id: "2", command: "save" }` is called, then the reply is `ok: false` with the name `CommandError`.
- Given a handler that returns a `Map`, when it is called, then the reply is `ok: false` and names the value that isn't plain data.
- Given a subscriber on a workspace's events, when two events are sent, then it receives envelopes with `seq` 1 and 2 and ids starting with the workspace's location; after unsubscribing it receives nothing.
- Given a routine whose start failed, when the tick sends `routines.ticked`, then the failure's error is `{ name, message }`, not an `Error`.
