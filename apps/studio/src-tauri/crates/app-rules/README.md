# halonic-app-rules

The Studio's trust and answer rules as plain Rust (HAL-21568, row 5b of the plan on HAL-21548): no Tauri, no window and no I/O. No `std::fs`, no network and no process: every file and dialog stays in the crates that call it. So the crate also builds for `wasm32-unknown-unknown`, where a second renderer can call the same rules; the desktop keeps calling them natively.

- **The folder question** (`question_text`, `shown_path`, the title and buttons): the canonical path with control, invisible and text-direction characters written out as `\u{…}`, and a long path shortened in the middle.
- **The instruction question** (`instruction_question_text`, `instruction_changes`): the agent, its workspace and the files added, removed and changed since the pin the person trusted before (`InstructionPin`), or that this is the first time.
- **Where a folder may open** (`FolderPlace`): a folder that holds a moved profile is refused as `profile_inside`, one inside the profile as `workspace_inside_profile` or, for a new workspace, `parent_private`.
- **A new workspace's name** (`check_workspace_name`): one plain folder name, the same on every platform, or `name_invalid` with a stable `reason`.
- **A risky inbox answer** (`RiskyAnswer`): the question the shell asks from the agent host's own copy of the item, and the body it confirms after a yes.
- **`TrustRefusal`**, the refusal the page reads.

The callers do the I/O: `halonic-trust-grant` (the opened folders, picked folders and dialogs), `halonic-trust-store` (the record files, and turning a `TrustError` into a `TrustRefusal`) and `halonic-agent-host` (the host's routes). They re-export what they used to define, so the shell's commands are unchanged.

The requirements stay with the behaviour they describe: `trust-grants` and `instruction-trust-grants` in `crates/trust-grant/requirements/`, and `risky-answer-confirm` in `apps/agent-host/requirements/`. The tests keep their names, which start with the requirement's.

```sh
cargo test -p halonic-app-rules
cargo clippy -p halonic-app-rules --target wasm32-unknown-unknown
```
