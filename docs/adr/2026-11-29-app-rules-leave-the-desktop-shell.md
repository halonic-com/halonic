# App rules leave the desktop shell: the host decides, a confirmer the page can't reach says yes

- **Status:** Proposed
- **Date:** 2026-11-29

## Context

The board decided that a second way of using the app (web or phone) must stay possible, and that the app's
rules move out of the desktop shell's Rust code into shared code any client can use (HAL-21548, item 5). Today
five shell files hold or wire those rules:

| File | What it holds |
| --- | --- |
| `apps/studio/src-tauri/src/trust.rs` with the `trust-grant` and `trust-store` crates | Which folder a trust grant may open, the question the person is asked, saving and revoking trust records |
| `instruction_trust.rs` (same crates) | Trusting an agent's instructions: the question, what changed since the last yes, the record |
| `tool_approvals.rs` | Where a source's tool approvals live, which file names the page may use there, the lock |
| `agent_host_risky_answer.rs` with `RiskyAnswer` in the `agent-host` crate | When the agent host answers 409 `needs_confirmation`, the shell asks in a native dialog and sends the confirmed answer on a route no page can name |
| `engine_routes.rs` | The engine routes a page may call, and the checks on each route's params |

The `plugin_folder*.rs` files hold no app rule: they only keep the page inside the profile's plugins folder.
The rules about plugins (fingerprint, trust, secrets) are already in core's `PluginService`.

Most of the rules are already shared. The record formats and stores are ports (`TrustStore`,
`InstructionTrustStore`, `ToolApprovalStore` in `@halonicjs/ports`, file stores in `fs-node`). The tool
approval rule is `approveListedTools` in `@halonicjs/app`. Which inbox answer is risky, and its digest, is
decided by the agent host (`answer-confirmation.ts`, requirement `agent-host.risky-answer-confirm`). What
Rust really adds is one thing: **the page is not trusted**. A compromised page must not be able to trust a
folder, trust instructions, approve a hire or reach an engine route by itself. The shell enforces that with
dialogs the page can't draw, routes the page can't name, and paths the page can't choose.

So "move the rules to shared code" can't mean "move them into the page". A web or phone page is no more
trusted than the desktop page. We looked at three options:

1. **Rules in a core package the page runs.** Simple, but the page decides for itself, which is exactly what a
   compromised page wants. Refused.
2. **Rules stay in Rust; other clients get their own copies.** Keeps the desktop safe, but every client
   re-implements security rules, and copies drift. Refused.
3. **The host decides, a confirmer says yes.** The rules run in the host process every client already talks to
   (the agent host on a laptop, the server in the cloud). Where a rule needs the person's yes, the host asks a
   *confirmer*: a surface the page can't draw or answer, with a key the page doesn't hold. Chosen.

## Decision

### 1. Pure rules go into one core package; the host enforces them

A new core package, `@halonicjs/app-rules`, holds the decisions as pure functions over plain data, with no
Node, browser or Tauri API (the caller passes in the hash function, since core may use no crypto API):

| Rule | From | In `@halonicjs/app-rules` |
| --- | --- | --- |
| Trust grant | `trust-grant` crate (`grants.rs`, `question.rs`, `place.rs`, `workspace_name.rs`) | whether a record may be granted for a place, the question's text and shown path, the workspace name rule |
| Instruction trust | `instruction_grant.rs`, `instruction_question.rs` | what changed since the last yes, the question's text |
| Risky answer | `answer-confirmation.ts` in `apps/agent-host`, `RiskyAnswer` in the `agent-host` crate | which answer needs a yes, the confirmation's lines, the digest |
| Engine routes | `engine_routes.rs` | the route table as data (`spec/engine-routes.json`) and the param checks |
| Tool approvals | `approveListedTools` in `@halonicjs/app` stays where it is | the file name rule (`is_store_file`) and the rule that approvals never live inside a workspace |

A new host package, `@halonicjs/host-app-rules` (layer `host`: core and Web-standard APIs only), serves them as
routes any client calls. The agent host mounts it on a laptop; `host/server` mounts it in the cloud. It uses
the existing stores through their ports. A client never writes a trust record, an instruction record or a tool
approval file itself any more; it asks the host.

### 2. One pattern for every "the person must say yes"

Trust grants, instruction trust and risky answers all follow the pattern the risky answer already uses:

1. The client calls the host's normal route (`POST /v1/trust/grant`, `POST /v1/instruction-trust/save`,
   `POST /v1/messaging/answer`).
2. When the rule needs a yes, the host saves nothing and answers 409 `needs_confirmation` with a
   `confirmation`: the lines to show, built only from the host's own data, and a digest of exactly what will
   be saved or sent.
3. A confirmer shows those lines and, on a yes, sends the confirmed call (`…/confirmed`) with the digest.
4. The host acts only when the digest still matches now, and otherwise answers 409 `item_changed`.

The confirmed routes are not reachable by a page:

- **Desktop:** as today, the shell's proxy refuses any page call to a confirmed route, and only the shell sends
  them, after its native dialog. The shell keeps the dialog code (`native_dialogs.rs`) and loses the rules.
- **Phone app:** the native app shows its own system prompt and signs the confirmed call with its device key
  (`device-keys`, `@halonicjs/signed-request`). The host accepts a confirmed call only with a signature from a
  confirmer key registered at pairing.
- **Web:** a browser tab has no surface its own page can't draw, so a web client is never a confirmer. It can
  ask; the yes comes from a paired confirmer (the desktop or the phone), or the action is refused. A web client
  can never trust a folder, trust instructions or approve a risky answer on its own.

The host keeps the list of confirmer keys in its profile, behind a port, never in memory.

### 3. What stays desktop-only

- The native dialogs and the folder pickers (`native_dialogs.rs`, `pick_folder`, `pick_parent_folder`).
- The opened-folders list and the path checks of the `fs_*`, `folder_*` and `plugin_folder_*` commands: they
  keep the desktop page inside folders the person opened. They are a desktop file service, not an app rule.
  A web or phone client reaches files only through the host.
- The keychain, windows, tray, updates and the proxy that refuses page calls to confirmed routes.
- The engine route check stays in the shell too, because the shell is the desktop page's only way to the
  engine. Its table is no longer written in Rust: `pnpm discover` generates
  `apps/studio/src-tauri/src/generated/engine_routes.rs` from `spec/engine-routes.json`, and the remote gateway
  and `host/server` read the same file.

### 4. The desktop behaves the same during the move

Each rule moves in this order, one pull request per step, and the click test stays green after each:

1. **Tests first.** The rule's Rust tests become shared test cases (JSON input and expected answer) in
   `packages/core/app-rules/cases/`. The TypeScript rule passes them, and a Rust test runs the same cases
   against the shell's current code. Both answer the same before anything is switched.
2. **The host serves the rule.** `host-app-rules` adds the route with `needs_confirmation`. Nothing calls it
   yet.
3. **The desktop switches.** The page calls the host route through its `studio-services` interface instead of
   the Tauri command. The shell's existing confirmation code (today `agent_host_risky_answer.rs`, renamed
   `agent_host_confirm.rs`) shows the native dialog for every kind of `needs_confirmation`, from the host's
   lines only. The old Tauri command is still there but unused.
4. **The Rust copy goes** (step 5e): the old commands and crate code are removed; the shared cases keep running
   in TypeScript.

The requirements (`trust-grants`, `agent-host.risky-answer-confirm` and the instruction trust and tool approval
requirements) keep their behaviour. Where their wording names "Studio's shell" as the only confirmer, the
change to "a confirmer" comes with a signed decision note in the pull request that makes it, as `AGENTS.md`
requires.

### 5. Who does what

| Step | Scope | Blocked by |
| --- | --- | --- |
| 5b | `@halonicjs/app-rules` and `host-app-rules` created; trust grant and instruction trust cases, rule and routes; the desktop switches; the confirmer key list port | this note, 1b |
| 5c | Tool approvals: the file name and location rules, the host route; the desktop stops writing approval files through `fs_*` | 5b (the packages) |
| 5d | Risky answer: the rule moves from `apps/agent-host` into `app-rules`; `agent_host_confirm.rs`; the engine route table as data and the generated Rust file | 5b (the packages) |
| 5e | Remove the Rust copies | 5b, 5c, 5d |

Julian reviews every step; the security reviewer reviews the shared cases.

## Consequences

- A second client gets the same rules by calling the host, and gets the person's yes from a confirmer, without
  any new security code of its own.
- The pattern makes one thing explicit that was implicit: the web client can't confirm. Web features that need
  a yes must work with a paired desktop or phone, or stay desktop and phone only.
- Desktop calls that were one Tauri command become a host call and, when needed, a shell dialog; a call costs
  one loopback request more.
- Confirmer keys are a new trust root. Adding or removing one is itself a confirmed action on an existing
  confirmer, and the key list's format is a port with a version.
- Open question for 5c: today the desktop page writes tool approvals itself through `fs_*`, so approving listed
  tools needs no yes the page can't fake. The move keeps that behaviour; whether an approval should go through
  the confirmation pattern is decided on 5c's plan with Julian.
- Checks that keep this true: the shared cases run in both languages until 5e; the generated route file fails
  `pnpm check` when stale; the layer table keeps `@halonicjs/app-rules` free of Node and browser APIs; the
  `renderer-free` rule (step 0b) keeps Tauri calls inside `studio-services`.
