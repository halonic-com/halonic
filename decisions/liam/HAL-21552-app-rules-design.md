# Decision: the app rules go into a plain Rust crate, built to WebAssembly and enforced in the agent host

- Approval: HAL-21552 (board item 5 of HAL-21548, as the board changed it on 29 Nov 2026; Julian reviews and signs)
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:s+xXFZllVTFkCA798cTLb68L6rDZ7+Zk/AkEp8jtqil6v8OQYr4cPalJx8Xqnijz2VPg/JUEqA1C3YjXf6ebCw==

The board wants a second way of using the app (web or phone) to stay possible. So the app's rules can't stay
only in the desktop shell. The board decided not to rewrite them in TypeScript: they go into a plain Rust crate,
are enforced where agents run (the agent host on a laptop, the server in the cloud), and every client reaches
them through the core service API. This note fixes how. Steps 5b to 5f of the plan on HAL-21548 build on it.

## Why the rules can't move into the page

A web or phone page is no more trusted than the desktop page. What the shell's Rust code really does is stop a
compromised page from trusting a folder, trusting an agent's instructions, approving a risky answer or reaching
an engine route by itself. The rules can be computed anywhere, for example to show a question early, but only
the agent host's verdict counts, and only a person's yes through a confirmer the host has checked unlocks an
action.

## 1. What goes into `halonic-app-rules`

A new crate, `apps/studio/src-tauri/crates/app-rules` (`halonic-app-rules`). It is pure: no file, clock,
network, thread, lock or random number. Its only dependencies are `serde`, `serde_json` and `sha2`, all of which
build for `wasm32-unknown-unknown`. It takes plain data and gives plain data back.

| Rule | Moves from | In `halonic-app-rules` |
| --- | --- | --- |
| Folder trust question | `trust-grant`: `question.rs` | `question_text`, `shown_path` and the titles and button labels |
| Instruction trust question | `trust-grant`: `instruction_question.rs` | `instruction_changes`, `instruction_question_text`, `TrustedBefore` |
| Workspace name | `trust-grant`: `workspace_name.rs` | the rule for one plain folder name |
| Trust records | `trust-store`: `record_file.rs`, `instruction_record.rs` | record checks (`InstructionRecord::from_value`, a trust record's fields), the record file name (`file_name`), the record's location |
| Grant decision | `trust-grant`: `grants.rs`, `instruction_grant.rs` | the decision part of `grant` and `grant_instructions`, as a function: given the record, the place (`FolderPlace`, `place.rs`), whether the folder was picked and what was trusted before, it answers "save", "ask with this question" or a refusal |
| Engine routes | the shell's `engine_routes.rs` | the route table and the param checks (`find_engine_route`, `engine_path`, `is_item_id`), with the `Method` and `Answer` types they use |
| Risky answer, the asking side | `agent-host`: `risky_answer.rs` | `RiskyAnswer::of`, `question`, `confirmed_body` |

Each rule's Rust tests move with it, unchanged, in the same pull request. The refusal kinds keep their names.

**"Picked" is the shell's word only.** Today a folder the person picked skips the question
(`TrustState::grant` asks only when the folder isn't picked). The grant decision takes "picked" as an input, and
that input comes only from the shell's native folder dialog, kept in `TrustState` and `PickedFolders` on the
desktop. A page's request, a phone's request or a web client's request never sets it: the agent host always
passes "not picked" for them. On the web, every grant asks.

### What stays in `trust-grant` and `trust-store`

Everything that touches the disk or the person: `FileTrustStore` and `FileInstructionTrustStore` (reading,
writing and listing record files, `unlinked.rs`), `PickedFolders` (`picked.rs`), the canonical paths and the
checks that a link swapped in can't change which folder opens, `is_trusted_folder` (`trusted.rs`), the opened
folders list, the picked state and the "one question at a time" state in `TrustState`. These keep their tests
and call `halonic-app-rules` for every decision. The shell's dialogs, folder pickers, keychain, windows and tray
stay desktop-only, as does the shell's proxy that refuses a page's call to a shell-only route.

### Not rewritten

- **Tool approvals** are already shared TypeScript rules: `approveListedTools` in `@halonicjs/app`,
  `packages/core/auto-approvals`, and the `ToolApprovalStore` port with its file store in `fs-node`. They are not
  rewritten in Rust or anywhere else. The shell's `tool_approvals.rs` only keeps the desktop page inside the
  right folder; it holds no rule and goes when the desktop changes approvals through the core service (step 5e).
- **Workspace trust** is already decided in TypeScript too: `TrustService` in `@halonicjs/app` builds the trust
  content, fingerprints it and compares it with the record, through the `fs-node` trust stores
  (`trust-store.ts`, `instruction-trust-store.ts`) the agent host already uses. Those stay. The record file name
  is written on both sides, so step 5b adds one fixture of locations and file names that runs against both
  `record_file.rs` and `fs-node`'s store.
- **Which inbox answer is risky**, the confirmation's lines and its digest are already decided in the agent host
  in TypeScript (`answer-confirmation.ts`, requirement `agent-host.risky-answer-confirm`), where agents run. They
  stay there. Only the shell's asking side moves into the crate.
- **The plugin folder commands** (`plugin_folder*.rs`) hold no app rule; plugin trust and secrets are in core's
  `PluginService`.

## 2. WebAssembly to reach Node

The agent host is Node. It runs the crate as WebAssembly, exactly as it runs the Noise session today
(`e2e-noise-wasm`, `@halonicjs/adapter-e2e-noise`, decided on HAL-12236):

- The crate builds natively for the shell and its tests, and to `wasm32-unknown-unknown` with a reproducible
  profile and remapped paths. No `wasm-bindgen`: a few plain exports that take JSON in an input buffer and write
  JSON to an output buffer. The exports and the only `unsafe` sit in `src/exports.rs`, which holds nothing else;
  the rest of the crate denies unsafe code.
- A new adapter, `@halonicjs/adapter-app-rules`, commits the `.wasm` file and loads it once per process. The CI
  job rebuilds it and fails when the bytes differ. A Workers or browser target gets its own small loader for the
  same file later; the rules don't change.
- Every call gets a fresh view of the output; a call that fails answers a refusal and never a partial value.

Why not a native Node addon (for example N-API): it needs a build per platform and processor (macOS on two,
Windows, Linux with glibc and musl, Android), each signed and shipped, and it can't load in Workers or a
browser. Native code in the agent host's process can also crash it.

Why not a sidecar process: also a build per platform, plus a process to start, supervise and stop, and a local
protocol between the two that needs its own protection. It doesn't run in Workers, a browser or on a phone, and
every call becomes a round trip.

WebAssembly is one file for every platform, runs in Node, Workers and a browser, keeps its memory apart from the
host's, and is the same code the shell runs natively. The cost: one more build step in the `tauri` CI job, which
changes `.github/` and comes with its own signed note in step 5c.

## 3. The service: `approval requested` and `answer approval`

When a rule answers "ask", the agent host saves and sends nothing. It keeps the exact record or answer it asks
about (a trust record's `grantedAt` included) and publishes an `approval requested` event on the core service
API:

- `id`: one approval, never reused.
- `kind`: `folder-trust`, `instruction-trust` or `risky-answer`.
- `question`: the lines to show, built by `halonic-app-rules` only from the host's own data, never from the
  page's text.
- `digest`: SHA-256 of the exact record or answer the host kept. The digest is no secret.
- `expiresAt`: when it counts as no.

A confirmer answers with the command `answer approval`: `{ id, digest, answer: "yes" | "no", host, signature }`.
On a yes the host saves or sends the record or answer it kept, never one from the answer, and only after
checking again that it still gives that digest; otherwise it answers `item_changed` and does nothing. The event
and the command are plain, serialisable data and part of the versioned app boundary (step 1b).

**No answer means no.** An approval is a yes only when a checked confirmer sends `yes` with the right digest
before `expiresAt`. Everything else is a no: a `no`, no answer in time, a closed window, a lost connection, a
restart of the host, a malformed answer, a missing or wrong signature, a different digest. While one approval is
open, a new request for a person's yes is refused as `busy` and the open one stays, as `TrustState` does today.
Nothing is saved or sent on a no, the action fails with `declined`, and nothing is retried as a yes. The host
keeps open approvals behind a port, not in module memory, and the deadline goes through the `Scheduler` port.

### Who may answer: the host checks the confirmer

Any client can read the event and its digest, so the digest proves nothing. The host accepts `answer approval`
only when it is signed by a **confirmer key** the host registered, over the approval's `id`, `digest`, `answer`
and the `host` it is for (the host's own id, so an answer can't be replayed to another host). The desktop
shell's answer is signed too; no answer is trusted for the way it arrived.

- **Desktop:** the shell asks in its native dialog and signs with its own key, kept in the keychain. The host
  registers that key when the shell starts it, on the shell's own connection, which a page can't reach.
- **Phone app:** the app shows its own system prompt and signs with its device key (`device-keys`). The host
  registers that key at pairing.
- **Web:** a browser page has no surface its own page can't draw, and no key the page can't read, so it is never
  a confirmer. It can cause an approval to be requested; the yes comes from a paired desktop or phone, or not at
  all.

Nothing in the host checks a confirmer's signature today. Step 5d builds the confirmer key list (behind a port,
in the profile) and the check. It may reuse the Ed25519 parts of `@halonicjs/host-signed-request`, but not its
format, which is the one for deployments to Halonic Cloud; 5d's plan says which.

**The phone's owner check.** On the phone, `risky-answer` keeps the Inbox's check (one owner check per 5
minutes). `folder-trust` and `instruction-trust` let code run with the person's rights, so I propose a strong
biometric each time, as for run approvals. That is a new flow on the phone, so 5d asks the board before the phone
prompt ships.

The confirmed risky answer route (`POST /v1/messaging/answer-confirmed`) becomes the first user of this shape.

### The shell's other questions stay desktop-only

The shell also asks natively before other host calls. None of them becomes a kind of `approval requested`, and
none is on the core service API; they stay shell-only routes no page can name:

| Shell code | What it guards | Why desktop-only |
| --- | --- | --- |
| `agent_host_unfenced_allow.rs` | the yes to run plugins and integrations without the sandbox | it turns off the computer's own protection; only the person at that computer decides |
| `agent_host_remote_asks.rs` | turning remote on, letting phones answer risky approvals, allowing a phone to pair | each one decides who may reach the computer or become a confirmer; a confirmer can't create confirmers, and pairing is how a phone becomes one |
| `SIGN_IN_CONFIRM`, `KEY_HAND_OVER` (`agent-host` crate) | the Paperclip key the shell keeps in the keychain | they move a secret from the keychain; only the shell holds it |

Making any of these a kind later needs its own signed note.

## 4. The desktop behaves the same during the move

One pull request per step, as the plan on HAL-21548 numbers them; the click test stays green after each one:

1. **5b, the crate.** Create `halonic-app-rules`, move the pure code and its tests into it, unchanged.
   `trust-grant`, `trust-store`, the shell and `agent-host` call it, and the file name fixture runs against both
   sides. Nothing else changes, so the old tests still pass with the same answers.
2. **5c, WebAssembly.** The wasm build, the CI byte check and `@halonicjs/adapter-app-rules`, with a test that runs
   the crate's test cases as JSON against the wasm build in Node.
3. **5d, the service.** The agent host enforces trust grants, instruction trust and risky answers with the
   adapter, through `approval requested` and `answer approval`, with the confirmer key list and its check.
4. **5e, tool approvals.** The desktop changes approvals through the core service; `tool_approvals.rs` goes.
5. **5f, the dialogs.** The shell's dialogs become a confirmer of the service; `trust.rs`, `instruction_trust.rs`
   and `agent_host_risky_answer.rs` keep only dialogs and service calls, and the old Tauri commands go.

The requirements keep their behaviour. Where one names "Studio's shell" as the only confirmer, its wording
changes in the pull request that adds another confirmer, with that pull request's own signed note.

## Covers

- apps/studio/src-tauri/crates/app-rules/
