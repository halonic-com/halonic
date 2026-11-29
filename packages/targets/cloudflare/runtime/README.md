# @halonicjs/target-cloudflare-runtime

The Halonic Worker on Cloudflare (HAL-6802, part 9 of HAL-197). `src/index.ts`
is the Worker: its default export has `fetch()`, and it re-exports the Durable
Object classes of `adapter-cloudflare-durable` under their fixed names.
`wrangler.toml` binds and migrates them.

- **Layer:** targets
- **Owner:** priya
- **Public API:** `@halonicjs/target-cloudflare-runtime`

## What `fetch()` answers

`GET` or `HEAD` on `/health` is 200 with `{"status":"ok"}`. The answer has no version, no
configuration and no name of anything bound, so a caller who isn't signed in learns nothing about the
deployment (requirement `runtime.health-route`). `POST /self-test` answers only for a deploy that set
its token (`runtime.self-test`). The deploy removes the token once the new version passed and serves
all traffic, so the route stays closed afterwards (`deploy.selftest-token-removed`).

Every other request goes to `host/server`'s handler with the Cloudflare adapters (HAL-9486,
requirement `runtime.serve`), so its rules apply as on any host: the `Host` and `Origin` checks, the
sign-in with the length-limited password check, the daily request ceiling and the one neutral 404 for
an unknown path. Four plain Worker variables (none is a secret) configure it:

| Variable | Meaning |
| --- | --- |
| `HALONIC_ALLOWED_HOSTS` | the `Host` names the API answers to, separated by commas. Any other name, such as a preview address, gets 421 and no API |
| `HALONIC_DEPLOYMENT_ID` | the deployment's id in `deployments.yaml` |
| `HALONIC_DAILY_REQUESTS` | optional: `limits.dailyRequests`, a whole number above zero |
| `HALONIC_DEFINITIONS_VERSION` | the definitions snapshot this Worker version serves; `halonic deploy` sets it. Without it the Worker serves the one `current` names (as under `wrangler dev`); a value that is empty or isn't a snapshot version is a configuration error |

A deployment that lacks a binding, a secret or one of the first two variables, or has a malformed one, answers every request
except `/health` with 503 and a fixed body; the names of what is missing go to the Worker's log only.
The client's address is `CF-Connecting-IP`. The workspace is trusted, since the deployer uploaded it.
A run starts from the snapshot's run-definitions index (`run-definitions.index.json`, also written by
`halonic deploy`), and the run object's alarm moves it on one step per timer until it ends. An agent
run answers 501, as on `halonic serve`.
A webhook finds its routine in the
snapshot's routine index (`routines.index.json`, written by `halonic deploy` from the same workspace
as the files, so the Worker reads no YAML) at every delivery and gets the same checks as on the Node host, so a signed delivery for a
routine starts its run and answers 202.

## Limits push from Halonic Cloud

A deployment Halonic Cloud sells through takes each scope's limits document at
`POST /cloud/limits/<scope>`, where the scope is `u/<id>` or `o/<id>` (requirement `runtime.limits-push`).
Only a request signed by one of Cloud's pinned `command` keys, in the `cloud-to-deployment` direction of
`@halonicjs/host-signed-request`, for this deployment's product and this scope's path, reaches the scope's
`UsageObject` (binding `USAGE`); every other one answers the same 401. The object keeps the nonce for the
time window and keeps the document unless it has that version or a newer one. A document may carry Cloud's
plan, `{ "state", "id", "version", "name" }`; unless its state is `none`, the object keeps its id, version and
name, which a stop for a reached limit and the account menu's summary then name
(requirements `runtime.limits-push-plan` and `runtime.limits-plan`). Two plain variables configure it:

| Variable | Meaning |
| --- | --- |
| `HALONIC_CLOUD_KEYS` | Cloud's published public key set, as JSON (`{"keys":[{"id","use","publicKey"}]}`) |
| `HALONIC_CLOUD_PRODUCT` | the product id Cloud sells this deployment as |

Without both and the `USAGE` binding, the path is an unknown path; with only some of them it answers 503.

`UsageObjectMeter` (`src/usage-meter.ts`) is the engine's `Meter` over that object, one per top-level run
(requirement `runtime.usage-meter`). It turns the object's refusals into the plan's stops; its load limits
keep their own codes (`usage.rate`, `usage.member.rate`, `usage.outbox-full`). The Worker doesn't give it to
the engine yet.

## Export and import routes (the contract for the CLI)

`halonic deploy export` and `import` talk to the Worker through routes that exist only while a one-job
admin key is set (requirement `runtime.admin-key`, ADR 5.6). A normal deployment has none: `/admin/...` is
the same neutral 404 as any unknown path.

**The secret.** `admin-key-hash` (the Workers secret `HALONIC_SECRET_ADMIN_KEY_HASH`) holds the SHA-256 of
the key in lower-case hex, never the key. The CLI makes a key for the job (32 random bytes, base64url), sets
the secret to its hash, runs the job and removes the secret when the job ends, success or failure.

**Calling a route.** Send the key as `Authorization: Bearer <key>`, never in a URL, to one of the
deployment's own host names (`HALONIC_ALLOWED_HOSTS`), with no `Origin` header. A request to any other
name, such as a preview address, or with an `Origin`, never reaches a route. A missing or wrong key is 401
`{"code":"unauthorized","message":"..."}`. Every answer carries `Cache-Control: no-store`.

| Route | Request | Answer |
| --- | --- | --- |
| `GET /admin/export` | optional `?scope=u/<id>` or `?scope=o/<id>` | 200 JSON: the manifest of `@halonicjs/format/runtime-export` (`formatVersion`, `deployment`, `exportedAt`, `files` with `path`, `bytes`, `sha256`) |
| `GET /admin/export/files/<path>` | `<path>` is one of the manifest's paths (`runs/<run id>.jsonl`, `records/<hash>.jsonl`, `blobs/<xx>/<sha256>`), with the manifest's `?scope=` | 200 the file's bytes as `application/octet-stream`; 404 for a path the manifest doesn't list |
| `PUT /admin/import/files/<path>` | the file's bytes as the body, `<path>` in the same three shapes | 204; the file is only staged |
| `POST /admin/import` | the manifest as JSON | 200 `{"imported":{"runs":n,"records":n,"blobs":n}}` once every staged file matches the manifest's size and SHA-256 and is applied; 409 `{"code":"files_missing" or "files_differ","paths":[...]}` and nothing applied otherwise |
| `POST /admin/sessions/revoke` | none | 204 once every browser signed in to the deployment is signed out (requirement `runtime.session-revoke`); it takes no lock |
| `POST /admin/scopes/delete` | `?scope=u/<id>` or `?scope=o/<id>` | 200 `{"deleted":{"runs":n}}` once every store of that scope is erased (requirement `runtime.delete-scope`); 400 `{"code":"bad_scope"}` for anything else. 409 `{"code":"usage_unsent"}`, with nothing erased, while the scope's usage rows still wait to go to Cloud (requirement `runtime.delete-scope-usage`). Run it, then again after a minute: a run whose first alarm hadn't put it in the run list yet, or whose alarm was running during the erase, is erased only then. If nobody may write to the scope between the two, call `POST /admin/sessions/revoke` first |

The two export routes answer now. `GET /admin/export` reads one file at a time to measure it, so a large
deployment takes a while. The export holds every run log, every collection's record log except the sign-in
tokens' and every blob; no secret store is in it. A run log, record log or text blob (valid UTF-8) that holds something shaped like a
secret stops the export: the manifest and that file answer 409 `{"code":"secret_found","path":"...","shape":"..."}`,
naming the file and the kind, never the text (requirement `runtime.export-data`). The check knows only common
key formats (`sk-`, `GOCSPX-`, `AIza`, `ghp_`, `github_pat_`, `xoxb-`), so a clean export is not proof that
it holds no secret; binary blobs are not scanned.

With `?scope=`, both export routes answer from that person's or organisation's stores alone: the whole
scope, private runs included, since the admin key is the operator's. A scope that isn't `u/<id>` or
`o/<id>` answers 400 `{"code":"bad_scope"}` (requirement `runtime.scope-export`).

**Importing.** Send each file with `PUT /admin/import/files/<path>` (up to 50 MiB; it is staged in the blobs
bucket under `import-staging/`), then the manifest with `POST /admin/import`. Nothing is written until every
listed file is staged with exactly the manifest's size and SHA-256, every file has been read as a log or blob
of its name, and the deployment holds no different data under the same run id or collection. The sign-in
tokens' collection is never imported. An answer other than 200 means the import stopped (files written before the stop stay, and sending it again is safe): 409 with
`files_missing`, `files_differ`, `files_refused` or `conflict` and the paths; 400 `bad_path` or `bad_manifest`;
413 `too_large`. A file the deployment already holds exactly is skipped, so a job that stopped can send the
same import again. After a success the staged files are removed; after a refusal they stay, so the CLI can
stage the missing or changed ones and post again. Files of a job that never finishes stay under
`import-staging/` until removed (requirement `runtime.import-data`).

## Durable Object classes

`wrangler.toml` lists the classes in one migration with SQLite storage. The
names are those of `durableObjectClassNames` and never change: Cloudflare
deletes an object's data with its class. `wrangler-config.test.ts` fails when
the migration, the bindings or the list differ, and `src/test/worker.spec.ts`
(run inside workerd) fails when the Worker stops exporting one. The rule is
`runtime.durable-object-migrations`.

The Worker's `RunObject` (`src/run-object.ts`) is the adapter's class with the
run list filled in: its alarm sends each run's summary to the D1 run list that
`runStore.list()` and the admin export read. `run-list.test.ts` checks it inside
workerd; the rule is `runtime.run-list`. Its alarm also hands each due timer to the
Worker's engine, built from `env` on the first timer, so a run the API started moves on
one step per timer. `run-driving.test.ts` checks a run from its start to `run.completed`
inside workerd; the rule is `runtime.run-driving`.

A harness step's bridge lives in its run object too: `WorkerBridgeServer`
(`src/worker-bridge-server.ts`) is the `HarnessBridgeServer` port on the bridge's Web entry. It
gives the run one credential, kept only as a hash in the run object's storage
(`src/run-credential-storage.ts`), and revokes it when the engine closes the bridge or the run
container's alarm stops the run. The rule is `runtime.worker-bridge`. The open bridges live only
in the run object's memory: if the object is evicted while a step runs, they are gone, and the
run's credential then works until it expires rather than until it is revoked. It expires at the
container's time cap counted from the bridge's opening, a little after the container's own
deadline; the container's alarm revokes it at that deadline as well.

`RunContainerObject` (`src/run-container-object.ts`, bound as `RUN_CONTAINER`) is the adapter's
class with its hooks filled: its container's intercepts go to the `ContainerOutbound` entrypoint,
which checks each request against the rules the object gave it in its props and sends a bridge
request to the run object of the same name, and it revokes the credential in that run object.
The class has no container until the configuration gives it one (HAL-18021). The rule is
`runtime.run-container-object`.

Where `RUN_CONTAINER` is bound, the run object's engine runs a run's Claude Code steps in that
container (`src/worker-harnesses.ts`): every step is placed in the sandbox, the bridge serves only
the keys the deployed workspace's provider files name (`src/worker-bridge-services.ts`, never the
Worker's own secrets), and the agent's `AGENTS.md` and skills from the deployed snapshot are
written into the container before Claude Code starts (`src/worker-claude-code.ts`). The
container's `/work` starts with the agent's working folder from the snapshot
(`src/worker-work-files.ts`, rule `runtime.worker-work-files`): at most 2,000 text files, 1 MiB
each and 10 MiB in all, never a credential file or a folder starting with `.`, written once per
container. Every user who can run the agent in a deployment can read those files. Before a step starts,
its sandbox asks the container object whether the deployment gives it a container, so a step
without one fails before anything starts. The API's engine only takes a harness step and leaves
it to its run object's timer. Without `RUN_CONTAINER`, a harness step fails the run with
`harness-unavailable`. The rule is `runtime.worker-executor`.

Container time has a spend guard (`src/container-spend.ts`) where the deployment binds `USAGE`, as
one Halonic Cloud sells through does. Before the container starts, the scope's `UsageObject`
reserves its full 14-minute cap, priced at `RUN_CONTAINER_COST_PER_SECOND` (a decimal in the plan's
currency) for every started second. A refused reservation fails the step with the plan's `plan.*`
code, and no container starts. With `USAGE` bound and no readable rate (missing, not a decimal, or
0), the step's sandbox check fails and no container starts: it never runs unguarded or for free.
The container object keeps the reservation in its own storage, and its end or its deadline
alarm, whichever comes first, settles it with the time the container ran, one record per run.
**A self-deployed Worker, with no `USAGE`, runs its containers with no limits.** The rule is
`runtime.run-container-spend`.

## Configuration and wiring

`createRuntime(env)` builds every Cloudflare adapter from the Worker's `env`:
the Durable Object, D1 and R2 bindings that `wrangler.toml` declares (`COORDINATION`,
`RUN`, `ROUTINES`, `DB`, `BLOBS`, `DEFINITIONS`), and the secrets. A secret is a Workers secret
named `HALONIC_SECRET_<NAME>`: `token-key` is `HALONIC_SECRET_TOKEN_KEY` (32 random
bytes in base64url) and `serve-password` is `HALONIC_SECRET_SERVE_PASSWORD` (the
PBKDF2 hash `halonic deploy` makes). Nothing else in `env` is read as a secret.
When a binding or one of these two secrets is missing, `createRuntime` throws a
`ConfigurationError` naming what is missing, never a value. `fetch()` builds it for every request except the health route. The rule is
the requirement `runtime.configuration`.

## What `scheduled()` does

`wrangler.toml` triggers the cron every minute. Each run asks the routines object
to tick for the cron's scheduled time, then sweeps the watchdog; the two are
independent, so one failing never skips the other. A failed tick or a run the
watchdog couldn't check makes `scheduled()` reject, with a message that names what
failed and never a value, so Cloudflare shows the cron run as failed. The rule is the
requirement `runtime.scheduled`.

The Worker's routines object (`src/routines-object.ts`) runs the routine scheduler of
`@halonicjs/app` on each tick: it reads the routines from the snapshot's routine index,
works out which are due in UTC, and starts their runs on the Worker's engine, each due
minute once. Scheduled routines belong to the deployment, because every scope reads the
deployment's definitions, so only the deployment's routines object ticks; a scope's starts
nothing. A due run that can't start, such as an agent routine, fails the cron run with the
routine's name. The rule is the requirement `runtime.scheduled-routines`.

## The password limit

`runtime.passwords` is the chained PBKDF2 hasher behind `limitPasswordLength`: a
password over 1,024 bytes (NFC, in UTF-8) is refused before any PBKDF2 work, so a
long guess costs the Worker nothing. `verify` answers `false` and `hash` rejects. The
rule is the requirement `runtime.password-limit`.

## Tests

`routes.test.ts`, `serve.test.ts`, `admin.test.ts` and `worker.node.test.ts` run in Node. `serve-workerd.test.ts` runs the API in workerd with real Durable Objects. `worker-scheduled.test.ts` runs the cron in workerd with a recording routines object. `worker-scheduled-routines.test.ts` runs the cron in workerd with the Worker's routines object and a snapshot of routines. `worker.test.ts` runs
`src/test/worker.spec.ts` inside workerd through the part 1 harness
(`@halonicjs/target-cloudflare-testing`), against the real Worker and real
Durable Objects.

`target.test.ts` runs the target contract suite from `@halonicjs/testing-contracts` (HAL-6803):
the contract of every port, built the way `createRuntime` builds it, and the capability refusals
(no port for programs or git, definitions and secrets that can only be read). Each case builds its
runtime with a `scope` (`runtime.scope`), which puts its blobs, snapshot and Durable Object names
under a name of its own on the shared bindings. The Durable Objects are the Worker's classes with a
clock the suite moves (`@halonicjs/adapter-cloudflare-durable/testing`). Refusal at validation and
run time (`capability-missing`) and the HTTP surface wait for the Worker to run workflows.
