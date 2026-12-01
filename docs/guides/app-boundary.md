# The app boundary

How a renderer talks to Halonic. The Studio's desktop screens are one renderer.
A web or phone renderer, or a test, is another. A second renderer uses the
boundary, `@halonicjs/app`, and nothing else from the engine. The desktop
screens aren't there yet (see below). This page is for anyone who writes a
renderer or moves feature logic out of React.

## What a renderer imports

A second renderer imports `@halonicjs/app` only. It never imports an adapter,
the engine, `node:*` or a provider SDK.

The desktop screens are not that strict today. The layer rule lets them import
any core package (`@halonicjs/ports`, `@halonicjs/std`, `@halonicjs/events`,
`@halonicjs/format`) and the Studio shell, and they read some services' state
directly. That gap is what a move to the boundary closes; the `renderer-free`
check below only keeps React, Tauri and `localStorage` out of feature logic. What a renderer needs from the app comes in three
forms:

- **Services**, by key.
- **Events**, as a stream.
- **Commands**, as plain calls.

## Services by key

A service is looked up by a typed key, never by importing its implementation:

```ts
const key = serviceKey<RoutineScheduler>("routines.scheduler");
const scheduler = services.get(key); // throws if nobody provides it
```

`services.find` (undefined if nobody provides the key) is the shell's lookup
only. Both throw for a key the feature doesn't list in `needs`, `wants` or
`provides`.

A feature lists the keys it `needs`, `wants` and `provides` in its
`feature.ts`. A feature may keep its keys in `src/service-keys.ts`, in plain
TypeScript, so another feature can use them without loading React. Only a few
features have that file so far. To check that a feature works on plain data
without React, test it with `HeadlessApp` (`@halonicjs/testing-headless-app`).

## Commands and events

A **command** is a plain async call that returns a plain object. An **event**
is a plain object sent to every subscriber of a stream:

```ts
const unsubscribe = scope.events.subscribe((envelope) => show(envelope));
const reply = await scope.commands.call({ id: "1", command: "workspace.save" });
```

The `nav.*` commands are the exception: they are not on the workspace scope.
The Studio registers them per open workspace on the shell's `TabNavigation`,
which has its own buses, and the active tab holds the history. A client that
sends `nav.go` through `scope.commands.call` or over the transport gets "No
handler". Their envelope ids (`navigation:N`) repeat across workspaces.

A second renderer never reaches into a service's state. It sends a command and
listens for the events that follow. Over `serveApp` it gets only commands and
events, no services by key.

## Plain data

Everything that crosses the boundary is plain data: a value that survives
`structuredClone` and JSON unchanged. That means no class instances, `Date`,
`Map`, functions or React state, and no `NaN` or `Infinity`. A command result
or event payload that isn't plain data fails the kernel's tests, and the
command bus answers it with `ok: false`. A feature's own tests catch the same
problem when they run it with `HeadlessApp`. To check a value yourself, use
`plainDataProblem(value)`: it names the path of the first problem, such as
`$.at is a Date, not a plain object.`.

Send an error as `{ name, message }`, not as an `Error`.

## The message form

Over any transport, a command and an event are messages. The shapes are
written once, in `packages/core/app/src/boundary-schema.ts`, and the spec
`packages/core/app/spec/app.schema.json` is generated from them.

A command goes in as `{ id, command, args }` and comes back as a reply with
the same `id`: `{ id, ok: true, result }` or `{ id, ok: false, error: { name, message } }`.
The reply never rejects. An unknown command, a handler that throws and a result
that isn't plain data all give `ok: false`.

An event arrives in an envelope, `{ id, seq, event, payload }`. `seq` counts
the stream's events from 1 with no gaps, so a client that sees a jump knows it
missed events. `id` is unique across open workspaces, except for `nav.*` events (see above).

## The reference transport

`@halonicjs/adapter-app-stdio` carries these messages over a byte stream, one
JSON frame per line. `serveApp` serves a workspace scope, and `connectApp` is
the client. It is the reference: another transport (a socket, a worker
message port) carries the same messages. The frames and the rules for a broken
connection are in [its README](../../packages/adapters/app-stdio/README.md).

## Ranged reads

A long list, such as the Inbox, is never sent whole. A client asks for a range:

- `{ from: "index", start, count }`: `count` items from position `start`.
- `{ from: "older", cursor, count }` or `{ from: "newer", cursor, count }`:
  items older or newer than the item with the id `cursor`.

`count` is at most 500. The answer is a page: `{ items, start, total, older?, newer? }`,
where `older` and `newer` are the cursors for the next read. A cursor whose
item is gone (deleted meanwhile) is an error, not a guess. To keep a list
current, the app sends a change by id: items added at a position, items
updated, ids removed and the new total. A client applies `removed`, then
`added` in order, then `updated`, and checks the new total.

## Routes as data

Where a window is, is plain data: `{ view, params }`. A view is a name
such as `inbox`, with optional `/` parts (`runs/step`). A route without
parameters is its view alone. Parameter values are
strings only. The Studio's views are the places, item kinds and rail pages
that features add in their `feature.ts`, plus the view of a freely named place
(`place`, with `key`, `step` and `asked`); a route to any other view is refused
by `nav.go`.

Going somewhere is a command on the workspace's `TabNavigation`: `nav.go`
(`{ route, replace? }`, answers a `Result`), `nav.back`, `nav.forward` and
`nav.current` (these answer `{ route, canGoBack, canGoForward }` itself), and `nav.changed` is the event when the route changes. The shell
draws from the current route.

**The deep-link form.** A route also has a stable text form: the view, then
`?` and the parameters as `name=value` joined by `&`, sorted by name, values
URI-encoded. `formatRoute` writes it and `parseRoute` reads it:

```ts
formatRoute({ view: "inbox", params: { item: "run 7" } }); // "inbox?item=run%207"
parseRoute("inbox?item=run%207"); // { ok: true, value: { view: "inbox", params: { item: "run 7" } } }
```

`nav.go`'s `route` is the text form. A text that doesn't parse (an empty view, a
repeated parameter, bad encoding) is refused and the route stays as it was.

## The boundary version

The messages are versioned. `appBoundaryVersion` is the number, and the spec's
`$id` is `https://halonic.com/spec/app/v<N>.schema.json`. A released copy sits
in `packages/core/app/spec/released/`. `pnpm check api-specs` fails a change
that breaks the released spec unless the version goes up (`v2`). If the
committed spec differs from the one generated from the schemas, the package's
tests fail. Change the schemas, regenerate with `SPEC_WRITE=1` (run the package's tests
with it set), and bump the version only when
the change breaks a client.

## The `renderer-free` check

`pnpm check renderer-free` keeps feature logic usable by a second renderer: a
feature's `.ts` file may not import React, and outside `@halonicjs/studio-services`
no Studio package may import `@tauri-apps/*` or read `localStorage`. The rules
are in [Checks](checks.md#renderer-free).

### Shrinking the exceptions list

Files that broke the rule when it landed are listed in
`tooling/check/renderer-free-exceptions.json`. The list only shrinks:

1. Pick an entry. Move the React code (hooks, context, components) into a
   `.tsx` file next to it, and keep the logic in the `.ts` file.
2. Remove the use from the entry, and the entry when no use is left. An entry
   for a use the file no longer has fails the check.
3. Run `pnpm check renderer-free`.

Never add an entry for new code. Fix the code instead.
