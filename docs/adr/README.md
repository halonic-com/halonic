# Architecture decision records

An architecture decision record (ADR) states one decision that shapes Halonic,
why we made it and what follows from it. Read the records to understand why the
code is built the way it is, before you change something they describe.

## Rules

- One decision per file, named `YYYY-MM-DD-short-title.md`.
- Use the [template](template.md).
- A record is not edited once it is accepted, except to fix a typo or to mark it
  as replaced. To change a decision, write a new record that says which one it
  replaces.
- A breaking change to a port (see [vendor code sits behind ports](2026-11-08-vendor-code-sits-behind-ports.md))
  comes with a record.

## Records

| Record | Decision |
| --- | --- |
| [Local first](2026-11-08-local-first.md) | Every feature works offline with local models before it gets a cloud option |
| [Definitions are files in git](2026-11-08-definitions-are-files-in-git.md) | A workspace is a folder of YAML and Markdown files, checked by schemas |
| [Runs are stored separately](2026-11-08-runs-are-stored-separately.md) | Each run is an append-only event log, kept apart from the definitions |
| [Artifacts are content-addressed](2026-11-08-artifacts-are-content-addressed.md) | Files a run produces are stored as blobs named by their hash |
| [Vendor code sits behind ports](2026-11-08-vendor-code-sits-behind-ports.md) | Everything vendor-specific is an adapter behind a port |
| [Model aliases](2026-11-08-model-aliases.md) | Agents name an alias; a file maps it to a provider and model |
| [Workflows are a statecharts subset](2026-11-08-workflows-are-a-statecharts-subset.md) | Workflows use a small, exact set of state types, defined as pure rules |
| [Interface is separate from logic](2026-11-08-interface-is-separate-from-logic.md) | All behaviour lives in a headless package; the Studio only renders it |
| [Testable by design](2026-11-08-testable-by-design.md) | Workflows, ports and requirements each have their own kind of test |
| [One interface codebase](2026-11-08-one-interface-codebase.md) | One React codebase for the Studio on desktop, Android and in the browser |
| [Plugins](2026-11-09-plugins.md) | One `plugin.yaml`; an integration is a plugin with only a backend (accepted) |
| [Port list and versions](2026-11-07-port-list-and-versions.md) | The first set of ports, one file each with a version, frozen once adapters start |
| [Record store compaction](2026-11-08-record-store-compaction.md) | `RecordStore.compact` drops overwritten and removed values from storage (v2) |
| [Sandbox fence proof](2026-11-09-sandbox-fence-proof.md) | A sandbox session proves its fence before `open` returns (v2) |
| [API types stand alone](2026-11-09-api-types-stand-alone.md) | `events` and `ports` use only each other, so callers get them without the engine |
| [Sandbox check reason codes](2026-11-09-sandbox-check-reason-codes.md) | `SandboxCheck.reason` is a listed code; Studio words it; no fallback (v3) |
| [Run snapshot is a cache](2026-11-09-run-snapshot-is-a-cache.md) | `RunStore` may drop a snapshot; only a crash can store part of an append |
| [Harness signed out](2026-11-09-harness-signed-out.md) | `detect()` can answer `signed-out`, with the version; never a guess (v2) |
| [Vcs versions and worktrees](2026-11-10-vcs-versions-and-worktrees.md) | `Vcs` reads commits, snapshots, renames, keeps worktrees, applies hunks (v2) |
| [MXC sandbox backend](2026-11-10-mxc-sandbox-backend.md) | On Windows 11, MXC is a second backend, used only after a trust check (proposed) |
| [Write only if unchanged](2026-11-10-write-only-if-unchanged.md) | `DefinitionStore.write` takes `expected` and won't write over a changed file (v2) |
| [Sandbox optional bridge](2026-11-10-sandbox-optional-bridge.md) | A profile's bridge may be `null`: no loopback, only the listed sites (v4) |
| [Package names](2026-11-11-package-names-inside-and-published.md) | Small private packages inside; on npm one package per layer, a subpath per piece |
| [Plugin cards on Home](2026-11-11-plugin-cards-on-home.md) | Cards show on Home; the panel is an optional tab, commands then cards |
| [Pluggable sandbox layer](2026-11-11-pluggable-sandbox-layer.md) | One choice over a list of backends, no fall-through; srt in WSL first on Windows (v6) |
| [Harness detect for one agent](2026-11-11-harness-detect-for-one-agent.md) | `detect()` can ask about an agent's settings folder; the probe sets only that variable (v3) |
| [Sandbox bridge on a socket](2026-11-11-sandbox-bridge-on-a-socket.md) | The profile's bridge says its kind: a loopback port, or a name srt's proxy sends to a Unix socket (v7) |
| [Sandbox check fix data](2026-11-12-sandbox-check-fix-data.md) | A refused check may name its fix as data: an install with the package manager found, or an AppArmor profile for one program (v7, optional) |
| [Google sign-in and the setup record](2026-11-14-google-sign-in-and-the-setup-record.md) | The callback sits outside the session with `state` as proof, on loopback only; the setup record holds no secret and points at its connector |
| [Only the remote gateway is reachable by a tunnel](2026-11-16-only-the-remote-gateway-is-reachable-by-a-tunnel.md) | `TunnelProvider` points only at the loopback remote gateway, which speaks a narrow, versioned protocol; resumable, foreground-only, no plain http |
| [Pairing and the end-to-end session](2026-11-18-pairing-and-the-end-to-end-session.md) | Gateway protocol v2 runs inside Noise: XXpsk3 to pair (the code is the psk, the check code comes from the handshake hash), IK to reconnect; `not-paired` only after the host proved itself |
| [A backend the app doesn't offer here says `not-offered`](2026-11-18-sandbox-reason-not-offered.md) | A new `SandboxUnavailableReason` for Studio's "on this computer", worded as "can't run … outside the sandbox yet" rather than "can't tell what's missing" (v8) |
| [DefinitionStore port version 3](2026-11-19-definition-store-port-version-3.md) | `list()` and `version()` take an opt-in `leaveOut` (folders and folder names); without it every store behaves as before, and a left-out file still reads and writes |
| [Studio hands a plugin its secrets](2026-11-19-studio-hands-a-plugin-its-secrets.md) | The keychain stays the only store; before each use Studio hands a trusted plugin's declared secrets to the agent host, which keeps them in memory only (proposed) |
| [The AgentPlacementStore port is at version 2: a choice is keyed by hub too](2026-11-19-agent-placements-are-keyed-by-hub.md) | `AgentPlacementKey` is `{ location, hub, agent }`; version 1 choices read as no choice, so the person chooses again |
| [Desktop engine in its own process](2026-11-20-desktop-engine-runs-in-its-own-process.md) | One engine process per workspace, owned by the shell; the page reaches it only through the shell, and it gets secrets over a private pipe |
| [Desktop engines are keyed by workspace path](2026-11-21-desktop-engines-are-keyed-by-workspace-path.md) | One supervisor runs an engine per workspace whatever window or app profile opens it; per-computer state sits in a folder keyed by the workspace's path; Code loads its own workspace under the project's |
| [The merge queue writes only its own cache area](2026-11-20-the-merge-queue-writes-only-its-own-cache-area.md) | The queue's cache token uploads only to `q/<hash>` and reads it before `main`'s entry; `main` never reads `q/`; only `ci.yml`'s `build` job uses the remote cache (proposed) |
| [A setup done for an older release says `setupAgain`](2026-11-21-sandbox-check-setup-again.md) | An optional flag on a `setup-needed` refusal, so Studio can tell "set up again" from "never set up" (v9) |
| [Access a removal with administrator rights left says `accessKept`](2026-11-22-sandbox-check-access-kept.md) | An optional flag on a `setup-needed` refusal, so Settings offers to remove the sandbox again (v11) |
| [A WSL distro without its runtime says `runtime-missing`](2026-11-21-sandbox-reason-runtime-missing.md) | A new `SandboxUnavailableReason` for Halonic's distro without its runtime, which repair installs without importing the distro again (v10) |
| [Apps talk to agents only through the engine](2026-11-24-agent-messaging.md) | Studio's apps see only `AgentMessaging`, with opaque IDs; Paperclip is one provider in the engine, with the key in the keychain and engine memory, a fixed request list, `https` only and no redirects; desktop engine now, server engine in phase 2 (proposed) |
| [Halonic ToolScript](2026-11-24-toolscript.md) | Actions and agent tools are a strict TypeScript profile run in an isolate (QuickJS, or a Dynamic Worker on Cloudflare) with only reviewed capabilities through `ctx`; one audience per host; packages in `halonic` behind the `ToolScriptHost` port |
| [The merge queue is run by a tested plugin job](2026-11-24-merge-controller-is-tested-code.md) | A `merge-control` job in the Agent tools plugin: pure `decide` over GitHub, task and runner-capacity facts, one tested rule per requirement, event wakes and proactive rebase, a recorder and day simulator, shadow mode before it acts, and two narrow write credentials of its own (proposed) |
| [Only the user runs action steppers](2026-11-24-action-sender.md) | An agent only files a request; the user's client runs each step through `ActionSender`, which sends only steps on a route list generated from the action catalog, checks every value and body field, confirms risky steps and asks for secrets in a native dialog, follows no redirect and gives no token back; `ActionRecords` keeps an append-only record outside every workspace; action events have a strict field allow-list (proposed) |
| [The AgentMessaging port is at version 3](2026-11-24-agent-messaging-port-version-3.md) | An Inbox item with `action` asks the user to run a stepper; it takes only an `action-result` answer, whose fields are on an allow-list with no account name and capped, untrusted error text; an answer that doesn't fit its item is refused with `bad-answer` (proposed) |
| [App rules leave the desktop shell](2026-11-29-app-rules-leave-the-desktop-shell.md) | Trust, instruction trust, tool approvals, risky answers and the engine route table are pure rules in `@halonicjs/app-rules`, enforced by a host service any client calls; a person's yes comes only from a confirmer the page can't reach (the desktop shell's dialog, the phone app's signed prompt, never a web page) (proposed) |

The exact rules of the workflow decision are in the
[workflow semantics spec](../specs/workflow-semantics.md).
