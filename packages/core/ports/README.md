# @halonicjs/ports

One file per port: the versioned interfaces that core logic depends on and adapters implement. Web types only.

- **Layer:** core
- **Owner:** liam
- **Public API:** `@halonicjs/ports`

## The ports

Each port file exports a version. The ports are **frozen**: adapters are
written against them, so a change may only add an optional output field,
an optional method or a new port. A new input that adapters must honor
counts as breaking. A breaking change bumps the version and comes with an
ADR (see [the port list ADR](../../../docs/adr/2026-11-07-port-list-and-versions.md)).
Every adapter for a port passes its contract suite in `packages/testing/contracts`.

| Port | File | Version | What it does | Contract suite |
| --- | --- | --- | --- | --- |
| `ActionRecords` | `action-records.ts` | 1 | each action request's record outside every workspace: append an event and read a request's events; append-only, refuses an event the action events' allow-list refuses | `action-records` (`FakeActionRecords` in `testing/contracts`) |
| `ActionSender` | `action-sender.ts` | 1 | runs one reviewed step of a stepper the user runs, with the user's own sign-in: a step from the generated route list by reference, never an address; send a call or operation step (an operation is one of the sender's own, today `paperclip.set-secret`), open a guided step's page, sign in, sign out, who am I; native dialogs for risky steps and secret values; no call takes or gives a token | `action-sender` (`FakeActionSender` in `testing/contracts`) |
| `AgentMessaging` | `agent-messaging.ts` | 8 | how Studio's apps talk to agents, whoever runs them: sources, agents, conversations, messages, inbox items and answers (an item may carry a `kind`, such as `approval` or `task`, for its badge, worked out with `inboxItemKind` when the source sets none; an item may ask several questions, answered with `answers` or a whole-item option such as Reject; an item the source can't take an answer to carries an `answerElsewhere` link instead; an item that ended without an answer is `closed`, `cancelled` or `expired`, and takes none; an answered item whose answer sent it back to its asker has `sentBack` until it is put again or ends; a `risky` item may name what approving it reaches in `reach`, by name only, never a value), attachments read through the engine, work, search and changes, with opaque IDs and no provider types; `listOpenAsks` gives the conversations' open asks (a work line asking the person, with its open inbox item) in one call; an action item asks the user to run a stepper and takes only an allow-listed `action-result` answer; a channel is a conversation with 2 to 8 agents, addressed through `to`, never through text | `agent-messaging` (with first adapter; `FakeAgentMessaging` in `testing/contracts` until then) |
| `AgentPlacementStore` | `agent-placement-store.ts` | 2 | each agent's "this computer" choice in the user's profile, keyed by workspace, hub and agent id; `AgentPlacement` decides | `agent-placement-store` |
| `Approvals` | `approvals.ts` | 1 | open approvals and registered confirmer keys; an approval left open by a restart counts as declined | approvals (with first adapter) |
| `BlobStore` | `blob-store.ts` | 1 | content-addressed bytes: attachments, large payloads, exports | `blob-store` |
| `ChatSessions` | `chat-sessions.ts` | 1 | each workspace's Build and agent chats in the user's profile on this computer; `core/assistant` decides what is kept | `chat-sessions` |
| `Clock` | `clock.ts` | 1 | the current time | `clock` |
| `ConnectionSettingsStore` | `connection-settings-store.ts` | 1 | each connector's "allow sending" setting in the user's profile; `ConnectionSettings` decides | `connection-settings-store` |
| `ConnectorClient` | `connector-client.ts` | 1 | connector tools (MCP over HTTP or stdio, built-in Google), and their factory | `connector-client` |
| `Coordination` | `coordination.ts` | 1 | leases, compare-and-set values, counters and windowed counts | `coordination` |
| `DefinitionStore` | `definition-store.ts` | 3 | the workspace files; `DefinitionSource` is its read-only side | `definition-store` |
| `DeployTarget` | `deploy-target.ts` | 2 | deploys a workspace to a host such as Cloudflare: lists the accounts the token reaches, plan, deploy with step events, status, rollback, export and import, unlock, sign everyone out, destroy; `halonic deploy` loads a target by name through its `DeployTargetEntry` (planned, not in 0.1.0) | `deploy-target` (with the fake target) |
| `Digest` | `digest.ts` | 1 | SHA-256 from the platform's WebCrypto | `digest` (with first adapter) |
| `FolderReader` | `folder-reader.ts` | 1 | every entry and byte of a folder, links listed but never followed; the plugin service hashes plugins | `folder-reader` |
| `Harness` | `harness.ts` | 3 | what drives an agent (Halonic, Claude Code, Codex): detect it, sign in, start, answer, cancel it | `harness` (with first adapter) |
| `HarnessBridgeServer` | `harness-bridge-server.ts` | 1 | opens one run's bridge: model requests to the provider, Halonic's tools and approvals over MCP; a model request the recorder refuses with `limit_reached` gets a 429 and never reaches the provider | `harness-bridge-server` (with first adapter) |
| `HostSettingsStore` | `host-settings-store.ts` | 1 | the settings kept where Halonic runs (assistant, sandbox default) in the user's profile, by key; `HostSettings` decides | `host-settings-store` |
| `HttpClient` | `http-client.ts` | 1 | outbound HTTP, replaces `FetchLike` | `http-client` (with first adapter) |
| `IdGenerator` | `id-generator.ts` | 1 | unique ids | `id-generator` |
| `InstructionTrustStore` | `instruction-trust-store.ts` | 1 | the pin of each agent's `AGENTS.md` and skills a person trusted, in the user's profile; `instructionTrust` compares | `instruction-trust-store` (with first adapter) |
| `Integration` | `integration.ts` | 2 | an integration's declaration and the `IntegrationHost` it is given: limited HTTP, scoped tokens, sign-in placements and `SignInTokens` | `integration` (own package) |
| `KnowledgeProvider` | `knowledge-provider.ts` | 1 | knowledge sources agents search and read, and their factory | `knowledge-provider` |
| `LlmCache` | `llm-cache.ts` | 1 | model answers reused by simulation re-runs | `llm-cache` (with first adapter) |
| `LlmProvider` | `llm-provider.ts` | 1 | model providers, and their factory | `llm-provider`, `llm-stream` |
| `MessageReactions` | `message-reactions.ts` | 1 | the six-emoji reactions on a conversation's messages: read them, and add or remove the person's own; never a message, so they wake nobody; `not-supported` where a source keeps none | `message-reactions` |
| `MessagingSync` | `messaging-sync.ts` | 1 | the collections a messaging provider keeps current in the engine's local copy (agents, conversations, inbox items, work): each read whole or as the changes after its watermark, already in `AgentMessaging`'s types, with a mapping version that makes the store load it whole again | `messaging-sync` (with first adapter) |
| `PasswordHasher` | `password-hasher.ts` | 1 | hash and check the sign-in password: scrypt for `serve`, chained PBKDF2 for cloud targets (both planned, not in 0.1.0) | `password-hasher` (with first adapter) |
| `PluginFolderWriter` | `plugin-folder-writer.ts` | 1 | places and removes whole plugin folders in the profile's plugins folder, never through a link | `plugin-folder-writer` |
| `ProgramProbe` | `program-probe.ts` | 2 | finds a harness's program and asks it something short, such as its version | `program-probe` (with first adapter) |
| `RecordStore` | `record-store.ts` | 2 | collection records as a change log; `compact` drops overwritten and removed values | `record-store` |
| `RemoteControl` | `remote-control.ts` | 1 | how Studio turns remote on and off, pairs a phone as a stream of events, lists and revokes paired phones and sets the risky-approvals switch, on loopback to the host | `remote-control` |
| `ResourceProbe` | `resource-probe.ts` | 1 | the engine's memory, the processes it started, a folder's size and free disk space | `resource-probe` |
| `RunExecutor` | `run-executor.ts` | 2 | start, send events, stream them, cancel (optional), chat turns; replaces `Runtime` and `RunHost` | `run-executor` (with the engine) |
| `RunStore` | `run-store.ts` | 1 | run event logs (append with a sequence check) and run summaries | `run-store` |
| `Sandbox` | `sandbox.ts` | 11 | runs programs in a fence and reports blocked accesses; its profile is Halonic's own format | `sandbox` (check; sessions with HAL-193) |
| `SandboxSettingStore` | `sandbox-setting-store.ts` | 1 | the person's sandbox choice (a backend or none) in the user's profile; `SandboxChoiceService` decides | `sandbox-setting-store` |
| `Scheduler` | `scheduler.ts` | 1 | run timers and the routine tick; timers may arrive late or twice | `scheduler` |
| `Secrets` | `secrets.ts` | 1 | configured secrets, read-only; `SecretStore` (same file and version) adds `set`, `remove` and `names` for a store the person owns | `secrets`, `secret-store` |
| `ServiceSignIn` | `service-sign-in.ts` | 1 | a service's own sign-in, run by a stepper step in the foreground: the connection file's address and company, start (code, approval page, expiry), follow until the key is in the keychain, cancel, who am I, revoke a test sign-in; Paperclip only; no call takes or gives a key | `service-sign-in` (`FakeServiceSignIn` in `testing/contracts`) |
| `TeamRunControl` | `team-run-control.ts` | 1 | how Studio's Runs app stops a team agent's run and wakes its agent on the same task again: takes the run's ID only, so the source checks again before it writes; refusals are a closed set of codes, never the source's text | `team-run-control` (type tests; with first adapter) |
| `TeamStatus` | `team-status.ts` | 1 | how Studio's Team screens read spend, seat use, pull requests and the merge queue: read-only by type, every answer as of its source's time, no seat account, login or review text | `team-status` (with first adapter; `FakeTeamStatus` in `testing/contracts` until then) |
| `TokenStore` | `token-store.ts` | 1 | secrets the server writes itself, such as refresh tokens | `token-store` |
| `ToolApprovalStore` | `tool-approval-store.ts` | 1 | approved listed tools in the user's profile, by workspace, source, name; `approveListedTools` decides | `tool-approval-store` (with first adapter) |
| `ToolScriptHost` | `tool-script-host.ts` | 1 | runs a built Halonic ToolScript in an isolate for one audience, with a capability registry, inputs and limits; answers with the output or a listed reason (ADR "Halonic ToolScript") | `tool-script-host` (`FakeToolScriptHost` in `testing/contracts`; QuickJS with T5) |
| `ToolScriptIsolate` | `tool-script-isolate.ts` | 1 | runs one ToolScript's code in a fresh isolate with an input, host functions and a run's limits; answers with the output or a listed reason, the log and the limits it applied. The `ctx` host builds on it (ADR "Halonic ToolScript") | `tool-script-isolate` (QuickJS and the fence suite with T4) |
| `TrustStore` | `trust-store.ts` | 1 | trust records in the user's profile, by location and fingerprint; `TrustService` decides | `trust-store` |
| `TunnelProvider` | `tunnel-provider.ts` | 1 | makes the remote gateway (and only it) reachable from a phone: capabilities, start, a status stream, stop | `tunnel-provider` (with the fake provider) |
| `TunnelResolver` | `tunnel-resolver.ts` | 1 | on the phone, turns an endpoint into a transport that reconnects with `tunnelReconnectDelayMs` while in the foreground | `tunnel-resolver` (with the fake provider) |
| `UnfencedRunConsentStore` | `unfenced-run-consent-store.ts` | 1 | the user's yes to run plugin and integration code without the sandbox; `UnfencedRuns` decides | `unfenced-run-consent-store` |
| `Vcs` | `vcs.ts` | 2 | version control of the workspace folder | `vcs`, `vcs-safety`, `vcs-hardened` (with first adapter) |

Suites marked "with first adapter" come with the first real adapter for
that port, and "with the engine" with the engine. The others are written
with the memory adapters.

`portVersions` holds the same list in code. A test fails when this table,
`portVersions` and the port files disagree.

`ConnectorFactoryContext.sandbox` is optional (the port stays at version 1). When it is set, a `stdio`
connector starts its program in that `SandboxSession` and nowhere else: a factory that starts programs
on this computer refuses the context, and a session whose fence proof isn't `fenced` starts nothing,
whatever the person said about running without the sandbox (requirement
`connector-sandbox-session`, draft until the sandboxed stdio adapter exists).

A model call that fails throws `ModelCallError`, whose `reason` says why:
`no-key`, `offline`, `model-missing`, `model-no-tools`, `out-of-memory`,
`key-refused`, `out-of-credit`, `provider-busy` or `refused`, with the `host` that didn't answer for `offline`. The engine uses
it to decide whether to try the next model. A provider finds `out-of-memory`
in a model server's error text with `isModelOutOfMemory` (requirement
`model-out-of-memory-text`). Check for it with
`isModelCallError`, not `instanceof`, because an adapter may have its own
copy of this package (requirement `model-call-error`). A chat turn outside a
run returns the models it skipped before calling them in
`ChatTurnResponse.skipped` (requirement `chat-turn-skipped`), and the listed tools
it left out because nobody approved them yet in `ChatTurnResponse.waiting`
(requirement `chat-turn-waiting`).

Three files hold shared types, not a port: `chat.ts` (the messages of a model
call), `run-failure-error.ts` and `cant-try-error.ts`. The second has
`RunFailureError`, which an adapter that isn't a model provider throws to tell
the engine why a run can't go on: the disk is full, or the sandbox or the
harness didn't start (requirement `run-failure-error`). Check for it with
`isRunFailureError`. The third has `CantTryError`, which a Try it or Test
adapter throws when a step needs a change left out of the run, so the run ends
as can't-try instead of failed (requirement `cant-try-error`). Check for it
with `isCantTryError`.

`denied-home-paths.ts` isn't a port either: it holds the one list of the paths
a harness run's sandbox denies in a person's home folder, such as `.ssh` and
`.aws`, which the sandbox's profile and a plugin's copy both use, and
`isDeniedHomePath`, which finds them at any depth (requirement
`denied-home-paths`).

`remote-gateway-protocol.ts` isn't a port either: it holds the messages a phone
and the host's remote gateway exchange (sessions, their events, approvals and
prompt input, nothing else), with their own version, `gatewayProtocolVersion`,
and a limit of `gatewayMaxMessageBytes` (65,519 bytes) per message (requirement
`remote-gateway-protocol`). Why only the gateway is ever reachable by a tunnel
is in the ADR "Only the remote gateway is reachable by a tunnel" in `docs/adr`.
`remote-gateway-session.ts` holds the end-to-end session those messages run in:
the Noise handshakes that pair and reconnect a phone, the binary frames, the two
cleartext refusals, and the pairing rules, limits and times (requirement
`remote-gateway-session`, ADR "Pairing and the end-to-end session").

## Rules that ship with the ports

Some port rules are code, not only text, so that every adapter applies the same one. They are exported
next to the ports:

| Export | What it does | Requirement |
| --- | --- | --- |
| `isSecretName`, `secretKey`, `isQuotableSecretName`, `describeSecretName` | the `Secrets` name rule: a letter, then letters, digits, `-` or `_`, at most 128 characters; `secretKey` gives the matching form (upper case, `-` as `_`) and throws a `RangeError` for a bad name | `secret-name-rule` |
| `workspaceSecrets`, `halonicSecretNames`, `hostSecretNames`, `isHalonicSecretName`, `tokenNamePrefix`, `isPluginSecretName`, `pluginSecretNamePrefix` | a view of `Secrets` for the names a workspace picks; it refuses Halonic's own secrets (the agent host's too), token names and plugin secrets | `workspace-secrets` |
| `pluginSecrets`, `pluginSecretSeparator` | a view of `Secrets` for one plugin's backend; it reads only the names stored for that plugin and refuses every other | `plugin-secrets` |
| `checkWorkspacePath`, `checkPublicWorkspacePath`, `isPrivateWorkspacePath` | the path rules of `DefinitionSource`: refuse unsafe paths, and private ones for the public check | `workspace-path-checks` |
| `checkLeaveOut`, `isLeftOut` | the opt-in `leaveOut` of `list()` and `version()`: refuse an unsafe folder or name, and tell whether a path is in a left-out folder or under a left-out name | `definition-store-left-out` |
| `segmentAsOpened` | a path segment as the private-entry rule compares names: without the code points HFS+ ignores, case folded, without trailing dots and spaces | `segment-as-opened` |
| `checkRunAppend`, `matchesRunFilter`, `startedAtOrAfter`, `compareRunSummaries`, `runLockFormat`, `runLockStaleAfterMs` | the append checks, list filter (`startedAtOrAfter` compares two ISO times as times), order and lock rules of `RunStore` | `run-store-checks` |
| `foldRecords`, `compactedChanges` | fold record changes into the current records, and into one `seed` each when compacting | `record-fold` |
| `checkCommitId` | refuses any `Vcs` version that is not a full commit id, with a `RangeError` | `vcs-commit-ref` |
| `isAgentPlacementFor` | whether a stored agent placement is valid for its key | `agent-placement-store` |
| `isSavedChat`, `savedChatIdPattern` | whether a stored chat is valid; the id rule that lets an adapter use the id as a file name | `chat-sessions` |
| `isInstructionTrustFor` | whether a stored trusted-instructions record is valid for its key | `instruction-trust-store` |
| `isUnreadableToolApprovalError`, `maxWaitingVersions` | recognise an unreadable tool approval without `instanceof`, and how many waiting versions of a tool are kept | `listed-tool-approval` |
| `isAllowedWebLink` | whether a `TeamStatus` web link may open in the system browser: a GitHub pull request page, or the connection's own Paperclip origin, port included | `team-status` |
| `effectiveToolScriptLimits`, `toolScriptCapabilityPath`, `toolScriptDefaultLimits` | a run's limits, only ever lowered from the host's; where a capability id sits on `ctx`; each audience's default limits | `tool-script-host` |
| `toolScriptSecretHandle`, `isToolScriptSecretHandle`, `isToolScriptStop` | make a secret handle a host function gives the script by reference, and recognise one or a `ToolScriptStop` without `instanceof` | `tool-script-isolate` |
| `priceOf` | what a model call costs from a `ModelPrice` and the tokens used | `model-price` |
| `addHarnessEnvironment`, `harnessBridgeTokenHeader` | add a harness's environment without replacing a variable that is set; the header that carries the run's bridge token | `harness-environment` |
| `signInCommandText` | a harness's sign-in for one agent's settings folder, as a person types it into PowerShell or `sh`, making the folder first; Studio's sign-in by hand and `halonic doctor` both show it | `harness-sign-in-command` |
| `bridgeCallCharge` | what a bridged call costs and who paid (`paidBy: "subscription"` for a sign-in call); `bridgeCallCost` is deprecated in its favour | `harness-bridge-server` |
| `maxIntegrationWaitMs` | the longest `IntegrationHost.wait`, 30 seconds | `integration-host` |
| `gatewayErrorCodes`, `gatewayClosingErrorCodes`, `gatewayRefusalCodes` | the remote gateway's error codes: those that close the connection and those that leave it open | `remote-gateway-protocol` |
| `gatewayMaxMessageBytes`, `gatewayMaxPromptLength`, `gatewayMaxIdLength`, `gatewayMaxWatches`, `gatewayMaxBufferedBytes` | the remote gateway's limits: 65,519 bytes per message, 10,000-unit prompts, 128-character ids, 16 watches and 1 MiB unsent per connection | `remote-gateway-protocol` |
| `encodeCleartextFrame`, `decodeCleartextFrame`, `gatewayFrameKinds` | the session's frame kinds, and the two cleartext refusals (`handshake-failed`, `pair-refused`) as bytes | `remote-gateway-session` |
| `pairCommitInput`, `pairCommitLabel`, `pairCommitNonceBytes` | the bytes the phone's commitment to pairing message 3 hashes, and the size of the nonce that keeps message 3 unpredictable | `remote-gateway-session` |
| `pairingRules`, `gatewaySessionLimits`, `gatewayMaxFrameBytes`, `gatewayMaxHandshakeBytes`, `gatewayMaxNameBytes` | the pairing rules (5-minute code, 2 minutes for Allow, 5 wrong tries, 10 failed tries a minute), the handshake timeout, rekeying, the session's length and the frame sizes | `remote-gateway-session` |
| `sandboxPackageManagers` | the package managers a `SandboxFix` can name, behind `SandboxPackageManager` | `sandbox-check-fix` |
| `sandboxUnavailableReasons`, `adapterFailures`, `modelCallErrorReasons` | the lists behind `SandboxUnavailableReason`, `AdapterFailure` and `ModelCallErrorReason` | `sandbox-check-reason`, `run-failure-error`, `model-call-error` |
| `tunnelStates`, `tunnelReasons` | the lists behind `TunnelState` and `TunnelReason` | `tunnel-provider` |
| `codeEndReasons`, `pairingEndReasons`, `phonePlatforms` | the lists behind `CodeEndReason`, `PairingEndReason` and `PhonePlatform` | `remote-control` |
| `assertTunnelConfig`, `assertGatewayTunnelConfig` | the runtime check of a `TunnelConfig`, and the host's check that it points at its own gateway port | `tunnel-provider` |
| `tunnelReconnectDelayMs`, `tunnelBackoff` | how long a `TunnelTransport` waits before each reconnect: 0.5 s, doubling to a base of at most 30 s, ±20 % jitter | `tunnel-resolver` |
| `newPairingCode`, `readPairingCode`, `formatPairingCode`, `pairingPskInput`, `checkCodeFromBytes`, `readCheckCode`, `formatCheckCode`, `encodePairingQr`, `decodePairingQr` | phone pairing's codes: the 12-symbol pairing code and its psk input, the 6-symbol check code from the handshake hash's HKDF bytes, and the QR payload of at most 150 bytes; the cases in `src/golden/pairing-vectors.json` are shared with the phone | `pairing-codes` |

The types these use (`RunFilter`, `RecordChange`, `ToolCall` and the rest) are exported from
`src/index.ts` and documented where they are declared.

## Example

What a port is and how an adapter satisfies one: a `Secrets` adapter over a plain map, core-style
code that takes ports as arguments, and the version check. The code lives in
[`examples/a-port-and-an-adapter.ts`](examples/a-port-and-an-adapter.ts), where it is typechecked
and run by `src/example.test.ts`; keep this copy in step with it. The file imports
`../src/index.ts`, because a package may not import itself by name; outside this package, import
`@halonicjs/ports` as below.

```ts
import { type Clock, portVersions, type Secrets } from "@halonicjs/ports";

/**
 * A port is an interface plus a version. This adapter satisfies the `Secrets`
 * port from a plain map, and the code that depends on the port never sees
 * the difference.
 */
class MapSecrets implements Secrets {
  // The port says names differing only in case or `-` versus `_` are the same secret.
  readonly #values = new Map<string, string>();

  constructor(values: Record<string, string>) {
    for (const [name, value] of Object.entries(values)) this.#values.set(this.#key(name), value);
  }

  #key(name: string): string {
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name) || name.length > 128) {
      throw new RangeError(`not a valid secret name: ${name}`);
    }
    return name.toUpperCase().replaceAll("-", "_");
  }

  async get(name: string): Promise<string | null> {
    return this.#values.get(this.#key(name)) ?? null;
  }
}

/** Core logic takes ports as arguments: it can run against any adapter, and tests fix the clock. */
async function describeKey(secrets: Secrets, clock: Clock): Promise<string> {
  const key = await secrets.get("provider-key");
  return `${clock.now().toISOString()}: ${key === null ? "no key" : "key set"}`;
}

/** Runs one adapter through the port and returns what it printed. */
export async function runExample(): Promise<string[]> {
  const secrets = new MapSecrets({ PROVIDER_KEY: "not-a-real-key" });
  const clock: Clock = { now: () => new Date("2026-01-01T00:00:00.000Z") };

  // The version check: an adapter records which version of the port it was written against.
  if (portVersions.Secrets !== 1) throw new Error("this adapter implements Secrets 1");

  return [
    `Secrets is version ${portVersions.Secrets}`,
    await describeKey(secrets, clock), // case and `-` versus `_` don't matter
    await describeKey(new MapSecrets({}), clock), // an unset name is `null`, not an error
  ];
}
```
