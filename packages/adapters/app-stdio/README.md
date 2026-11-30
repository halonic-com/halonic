# @halonicjs/adapter-app-stdio

The app boundary of `@halonicjs/app` over a byte stream, one JSON frame per line, so a client in
another process (a web or phone renderer's host, a test) runs commands and receives events. It is
the reference transport: other transports carry the same messages.

- **Layer:** adapters
- **Owner:** liam
- **Runtime:** node
- **Public API:** `@halonicjs/adapter-app-stdio`

## Frames

| Direction | Frame | Carries |
| --- | --- | --- |
| client → app | `{ kind: "call", message }` | a `commandMessage` (`{ id, command, args }`) |
| client → app | `{ kind: "subscribe" }`, `{ kind: "unsubscribe" }` | starts or stops the event stream |
| app → client | `{ kind: "reply", reply }` | the `commandReply` with the call's `id` |
| app → client | `{ kind: "event", envelope }` | an `eventEnvelope` (`{ id, seq, event, payload }`) |
| app → client | `{ kind: "refused", reason }` | why a line from the client wasn't a frame |

The messages inside the frames are the ones in `packages/core/app/spec/app.schema.json`.

| API | What it does | Requirement |
| --- | --- | --- |
| `serveApp` | serves a workspace scope (its `commands` and `events`) to one client over a stream pair, such as `process.stdin` and `process.stdout` | `app-stdio.transport` |
| `connectApp` | the client: `call(command, args)`, `subscribe(listener)`, `problems`, `close()`; waiting calls reject with `AppConnectionClosed` when the app's output ends | `app-stdio.transport` |

## Example

```ts
// The app's process:
await serveApp({ app: scope, input: process.stdin, output: process.stdout }).ended;

// The client's process:
const child = spawn(process.execPath, ["serve-app.ts"], { stdio: ["pipe", "pipe", "inherit"] });
const client = connectApp({ input: child.stdout, output: child.stdin });
client.subscribe((envelope) => console.log(envelope.seq, envelope.event));
const reply = await client.call("workspace.save");
```

`packages/testing/headless-app/src/overview-over-stdio.test.ts` runs the headless Overview this way.
