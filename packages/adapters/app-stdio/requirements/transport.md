# app-stdio.transport

- Status: active
- Since: unreleased
- Source: HAL-21561 (board addition to HAL-21548, item 1: a second client in another process)

The stdio transport shall carry the app boundary over a byte stream as one JSON frame per line. When the client sends a `call` frame, the app shall answer with a `reply` frame carrying the command's reply with the same id. While the client is subscribed, the app shall send every event as an `event` frame with its envelope, in the order the events were sent; after `unsubscribe` or the end of the client's input it shall send none. If a line is not JSON or not a frame, then the receiving side shall not stop: the app shall answer with a `refused` frame saying why, and the client shall keep the reason in its problems. If the app's output ends or either stream fails while calls are waiting, then those calls shall reject with `AppConnectionClosed`, nothing more shall be written to a failed or ended stream, the app's connection shall end with the stream's error, and neither process shall crash. If a client's event listener throws, then the client shall pass the error to its `onListenerError` (or keep it in its problems) and the other listeners and the connection shall carry on. The client shall keep its newest 100 problems and count the older ones. The event stream shall stop only when the last of the client's listeners leaves.

## Examples

- Given an app with a handler for `greet`, when the client calls `greet` with `Ada`, then it gets the reply `{ ok: true, result: "Hello Ada" }` with its own id.
- Given a subscribed client, when the app sends two events, then the client receives envelopes with `seq` 1 and 2; after unsubscribing it receives nothing more.
- Given a client that writes `not json`, then the app answers with a `refused` frame and still answers the next call.
- Given a waiting call, when the app's output ends, then the call rejects with `AppConnectionClosed`.
- Given the Overview feature served in a separate Node process, when a client calls `overview.start` over the child's stdin and stdout, then it receives the `overview.changed` event with the same overview as in-process.
- Given a waiting call and a command still running in the app, when the pipe from the app to the client fails, then the call rejects with `AppConnectionClosed`, the app's connection ends with that error, and no process crashes.
- Given the stream of the client's frames to the app fails, when the app's connection is checked, then it has ended with the error.
- Given a closed client, when a listener subscribes, then nothing is written and nothing throws.
- Given two listeners, one of which throws, when an event arrives, then the other still receives it, the error goes to `onListenerError`, and the next call is answered.
- Given two listeners, when one leaves, then the other still receives events.
- Given 105 unreadable lines from the app, then the client keeps the newest 100 problems and counts 5 dropped.
