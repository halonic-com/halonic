# @halonicjs/host-server

The `Request → Response` handler behind `halonic serve` and the cloud Worker. `createServer` builds the handler with its security layer: the `Host` check (loopback names only when no password is set), the exact `Origin` check, strict response headers, a body limit enforced while the body streams, and errors that are a code and a short message. `GET /api/hello`, the sign-in routes, `GET /api/trust`, the routes that start, follow and steer a run, and `POST /api/chat-turn` (one model turn; agent settings name the API key's secret and never carry it, a closed request aborts the model call, and a caller that accepts `application/x-ndjson` gets the answer's text line by line as it is written, then the response or the error as the last line: `server.chat-turn-stream`) answer; every other path answers 404 for now. Web-standard APIs only, with every outside dependency behind a port.

- **Layer:** host
- **Owner:** elena
- **Public API:** `@halonicjs/host-server`

## Starting a run needs a trusted workspace

The server asks the host's trust gate before it starts any run, on every request. It keeps no answer from before, so a workspace that changed since you trusted it starts nothing.

- `POST /api/runs` starts a workflow and `POST /api/agent-runs` starts one agent. Both need a sign-in when a password is set and `Content-Type: application/json` (anything else answers 415).
- `GET /api/runs/<runId>` answers a run's summary, `POST /api/runs/<runId>/events` delivers an event (`{ event, payload?, callId? }` on an owner server; see below for a many-user server) and `POST /api/runs/<runId>/cancel` cancels. They need a sign-in when a password is set, and the two POSTs need `Content-Type: application/json`. Delivering an event needs a trusted workspace; cancelling does not.
- On a many-user server (`mode` `many`), `POST /api/runs/<runId>/events` takes exactly `{ handle, payload }`: the `handle` of the answer being given and its `payload`. Any other body answers **400** (`bad_request`). A `handle` that is unknown, already spent or belongs to another run or another user answers **404** with the code `answer_not_found`. A successful answer is `{ id }`.
- `GET /api/waiting-runs` answers `{ runs, agents }`: the summaries of this workspace's runs that wait for an answer, newest first, at most 100, and, by id, the names of the agents and subagents their approvals name, from the optional `workspace.agentNames()` port. An id without a name is left out, and when the names can't be read, `agents` is empty and the runs are still listed. When the host gives `workspace.waitFacts()`, it also answers `context`: by run id, the run's workflow name, the waiting step's description as written, the text the run started with in its workflow's `start.field`, and whether the test model wrote its answers (`sample`). A run whose log can't be read is left out of it, and when the workflows can't be read it is empty. It needs a sign-in when a password is set and no trust, and changes nothing. The Studio Inbox on a phone reads it.
- `GET /api/runs/<runId>/events?after=<seq>` streams the run's events as server-sent events: a `run` message per event with its `seq` as the id, then `end` when the run is over. A stream that closes without `end` broke, and the client asks again with the last `seq` (`after`, or a `Last-Event-ID` header, which wins). It needs a sign-in like the others and no trust.
- When the workspace isn't trusted (new, changed since it was trusted, unreadable or refused), both answer **403** with the code `workspace_not_trusted` and start nothing.
- When the trust check itself fails, both answer **500** with the code `internal_error` and start nothing. A failed check counts as no trust.
- A run on the test model isn't exempt. The CLI skips the trust check for a workspace that can only reach the test model; the server doesn't.
- A malformed start request gets 400 before the gate is asked.
- `GET /api/trust` shows the decision, read-only: its state and a short message, behind the sign-in. No route grants trust, saves a record or updates one. Only a person at the computer grants trust, with `halonic trust`.

The rule is the requirement `server.trust-gate`.

## Harness agents run on the host

An agent in a harness (Claude Code or Codex) runs on the machine the server runs on, through the host's own engine, in the host's sandbox. A start request can't change that: `POST /api/runs` and `POST /api/agent-runs` answer **400** (`bad_request`) when the body names `harness`, `placement`, `sandbox`, `profile`, `workingFolder` or `allowedSites`, and start nothing. The gate and the sign-in apply as for any start. The rule is the requirement `server.harness-on-host`.

## Daily request ceiling

A deployment can cap how many requests its server answers per UTC day. Set `limits.dailyRequests` on the deployment in `deployments.yaml` (a whole number above zero). There is no default: with no `dailyRequests`, nothing is counted and nothing is capped. The ceiling is the same on `halonic serve` and on Cloudflare.

- Only a request that proved who sent it counts: a signed-in request (on a many-user server, one with a verified session) or a webhook delivery whose signature checks out. It counts once that proof passes.
- `GET /api/hello`, the sign-in routes, requests with no session and unsigned webhooks don't count, so a caller who isn't signed in can't use up the day. The sign-in limiter still guards the sign-in.
- A request refused by the `Host` or `Origin` check doesn't count.
- A request past the ceiling gets status 429 with the code `daily_limit_reached` and a `Retry-After` header: the whole seconds until the next UTC midnight. It never reaches a route, so it never starts a run.

## The engine role's server

`createEngineServer` is a second, smaller server, for the background engine that the desktop shell launches (B1). Only that shell may call it, so there is no sign-in and no password. Before it looks at the path, it refuses a `Host` other than `127.0.0.1:<port>` or `localhost:<port>` (421), any `Origin` header (403), and a request without `Authorization: Bearer <launch token>` (401 `launch_token_required`). So a caller without the token gets 401 on every path and can't tell which ones exist. The agent host's server uses the same checks (`launchRequestRefusal`), and one suite in `@halonicjs/testing-contracts` runs against both.

It never uses `createServer`'s routes. It serves its own `GET /api/hello` (only `{ runExecutorVersion }`), the run routes (`POST /api/runs`, `POST /api/agent-runs`, `GET /api/waiting-runs`, `GET /api/runs/<runId>`, `GET` and `POST /api/runs/<runId>/events`, `POST /api/runs/<runId>/cancel`), `GET /api/run-updates` (a server-sent event per run change, with only `runId`, `status` and `seq`, and no replay), and two routine routes: `GET /api/routines` lists every routine with its next start, and `POST /api/routines/<hub or @workspace>/<routine>/run` starts one that is on now, after the trust check, as a manual trigger. `POST /api/chat-turn` is `serve`'s own chat-turn handler, so Studio's Try it chats through a background engine; the engine role can't be built without its `modelSettings` port, the check that a stored key goes only to an address a provider file of the trusted live version names. The shapes are in `src/engine-api.ts`. Every other path answers 404 to a caller with the token. The rules are the requirements `server.engine-server`, `server.engine-run-updates`, `server.engine-routines` and, for the chat turn, `server.chat-turn-model-address`.

## `GET /api/hello`

Answers 200 without a sign-in, with exactly six keys:

```json
{ "product": "halonic", "version": "0.1.0", "minAppVersion": "0.1.0", "runExecutorVersion": 2, "mode": "owner", "minStudioVersion": "0.1.0" }
```

`version` is the server's version and `minAppVersion` is the oldest Android app this server works with. `runExecutorVersion` is the version of the `RunExecutor` port the server honors; a remote executor reads it before it sends an answer that names a wait step. `mode` is `owner` for one owner and `many` for a many-user server, and `minStudioVersion` is the oldest Studio the protocol works with: a fixed floor, not the server's version. Studio reads both before it attaches, so it refuses a product's many-user server and a server that needs a newer Studio. The Android app calls the route before it opens the sign-in page, to check it can talk to this server. It tells nothing else: no workspace name, host name or user. It sits behind the same `Host` and `Origin` checks and the same ceiling as every other route.

## Example

```ts
import { createServer, type ServerOptions } from "@halonicjs/host-server";

// A host builds a server from its config and ports, then hands each request to `handle`.
declare const options: ServerOptions;
const server = createServer(options);
const response = await server.handle(
  new Request("http://localhost/api/hello", { headers: { host: "localhost" } }),
);
```
