# halonic-app-rules

The Studio's trust and answer rules as plain Rust (HAL-21568, row 5b of the plan on HAL-21548): no Tauri, no window and no I/O. No file access, no network and no process: every file and dialog stays in the crates that call it. So the crate also builds for `wasm32-unknown-unknown`, where a second renderer can call the same rules; the desktop keeps calling them natively.

- **The folder question** (`question_text`, `shown_path`, the title and buttons): the canonical path with control, invisible and text-direction characters written out as `\u{…}`, and a long path shortened in the middle.
- **The instruction question** (`instruction_question_text`, `instruction_changes`): the agent, its workspace and the files added, removed and changed since the pin the person trusted before (`InstructionPin`), or that this is the first time.
- **Where a folder may open** (`FolderPlace`): a folder that holds a moved profile is refused as `profile_inside`, one inside the profile as `workspace_inside_profile` or, for a new workspace, `parent_private`.
- **A new workspace's name** (`check_workspace_name`): one plain folder name, the same on every platform, or `name_invalid` with a stable `reason`.
- **A risky inbox answer** (`RiskyAnswer`): the question the shell asks from the agent host's own copy of the item, and the body it confirms after a yes.
- **The grant decision** (`Grant::decide`, HAL-21602): from the record's location (`record_location`), where its folder is, whether the person picked it in the shell's own dialog and what they trusted before, it answers save, ask with this question, or a refusal. Instructions always ask. Only the shell's dialog may say "picked"; any other request is "not picked".
- **Trust records** (`InstructionRecord::from_value` and its checks, `record_file`): a record file's name, the SHA-256 of its location's UTF-16 code units, and its layout. `tests/fixtures/file-names.tsv` lists locations with the names `fs-node` gives them; this crate's tests and `fs-node`'s `trust-store.test.ts` both check it.
- **Engine routes** (`find_engine_route`, `engine_path`, `is_item_id`, with `Method` and `Answer`): the engine routes a page may call through the shell, and the checks on each param before a path is built.
- **`TrustRefusal`**, the refusal the page reads.

The callers do the I/O: `halonic-trust-grant` (the opened folders, picked folders and dialogs), `halonic-trust-store` (reading and writing the record files, and turning a `TrustError` into a `TrustRefusal`), `halonic-agent-host` (the host's routes) and the shell (calling the engine). They re-export what they used to define, so the shell's commands are unchanged.

The requirements stay with the behaviour they describe: `trust-grants` and `instruction-trust-grants` in `crates/trust-grant/requirements/`, and `risky-answer-confirm` in `apps/agent-host/requirements/`. The tests keep their names, which start with the requirement's.

## WebAssembly

Since HAL-21575 the crate also builds to `app-rules.wasm`, which `@halonicjs/adapter-app-rules` commits and loads in Node. No `wasm-bindgen`: `src/exports.rs`, the only module that may use unsafe code, exports four plain functions. The host writes a request into the input buffer, and `rules_call` answers with the length of the answer it left at `rules_output`. `src/json_call.rs` reads the request, `{"rule": "<name>", "args": {…}}`, and answers `{"ok": …}` or `{"refused": {"kind", "message", …}}`. A malformed request gets a `bad_request` refusal. The rule names follow the functions above (`check_workspace_name`, `grant_decision`, `engine_path`, `risky_answer` and the others in `src/json_call/`).

`tests/vectors.json` holds the crate's test cases as requests and their answers. `tests/json_call.rs` checks them natively and the adapter checks them against the `.wasm`, so both builds answer the same. When a rule changes, add its cases there.

The `tauri` CI job builds the file with the `app-rules-wasm` profile and remapped paths, uploads it as the `app-rules-wasm` artifact and fails when the committed file differs. After a change to the crate, commit that artifact as `packages/adapters/app-rules/src/app-rules.wasm`.

```sh
cargo test -p halonic-app-rules
cargo clippy -p halonic-app-rules --target wasm32-unknown-unknown
cargo rustc -p halonic-app-rules --profile app-rules-wasm --locked \
  --target wasm32-unknown-unknown --crate-type cdylib
```
