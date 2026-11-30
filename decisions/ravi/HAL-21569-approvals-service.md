# Decision: tool approvals go through the agent host; the desktop's Tauri store and its folder go

- Task: HAL-21569 (step 5e of the plan on HAL-21548)
- Approval: Liam signs this note in review of the pull request; design note `decisions/liam/HAL-21552-app-rules-design.md` ("Tool approvals … go when the desktop changes approvals through the core service (step 5e)")
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:5MU1htrOFju1mNgs6NWvPxQ2ZI51bhDXkFzNCEJ9D0BBVsccXJEpLYcnYHh7Yns1rEuzhImhSvLUPc7qqEzNCw==

## What changes

- The agent host keeps the listed tool approvals in the profile's `tool-approvals`, in the CLI's
  own files (`FileToolApprovalStore`), and serves them on `POST /v1/tool-approvals/…`
  (`agent-host.tool-approval-routes`). The desktop page uses `AgentHostToolApprovalStore` from
  `agent-host-client` (`agent-host-client.tool-approval-store`), through the shell's route table.
- `fs-tauri.tool-approval-store` is **retired**: `TauriToolApprovalStore`, its helpers and its
  test file (`packages/adapters/fs-tauri/src/tool-approval-store.test.ts`) are deleted, with the
  `"tool-approvals"` folder of the fake file shell in `fake-file-shell.test-helper.ts`.
- `studio.src-tauri.tool-approval-folder` is **retired**: `tool_approvals.rs` and
  `tool_approvals_tests.rs` are deleted, and the `fs_*` commands lose the `"tool-approvals"`
  folder and their `source` argument.

## Why

The board asked that a second way of using the app (web or phone) stay possible, so the page
can't keep files of its own for an app rule. Tool approvals were already decided in shared
TypeScript; only the store's route through the shell had to move to where agents run.

No behaviour is weakened. The deleted tests' cases are proved again against the host:

| Deleted case | Where it is proved now |
| --- | --- |
| `tool_approvals_find_the_source_s_folder_of_an_opened_workspace` | `tool-approval-routes.test.ts`: "keeps an approval in the CLI's files for the workspace's real path", "keys the approvals by the real path …", "refuses a folder it doesn't serve, and makes no folder" |
| `tool_approvals_refuse_a_folder_inside_the_workspace` | "keeps no approval when the profile is inside the workspace"; `fs-node.tool-approval-files` |
| `tool_approvals_work_only_on_the_store_s_own_files` | "works out the file from the tool's name …", "takes no folder or file name from the page" |
| `tool_approvals_write_private_files_under_the_lock_and_remove_them` | "writes private files, and revoke removes them"; the lock is `FileToolApprovalStore`'s, proved in `fs-node` |
| `tool_approvals_remove_from_a_source_with_no_folder_makes_nothing` | "revokes a tool of a source with no folder without making one" |
| `fs-tauri` store tests (the shared contract and the shell's refusals) | `tool-approval-service.test.ts` runs `contracts.tool-approval-store` through the client, the host's routes and the CLI's files; the refusals are the host's, in `tool-approval-routes.test.ts` and `agent-host-client`'s `tool-approval-store.test.ts` |

The new route test "writes private files, and revoke removes them" checks POSIX file modes, so it
skips on Windows (`[platform:win32]`), where Node reports no such modes.

## Covers

- fs-tauri.tool-approval-store
- apps/agent-host/src/tool-approval/tool-approval-routes.test.ts
- packages/adapters/fs-tauri/requirements/tool-approval-store.md
- packages/adapters/fs-tauri/src/tool-approval-store.test.ts
- packages/adapters/fs-tauri/src/fake-file-shell.test-helper.ts
- apps/studio/src-tauri/requirements/tool-approval-folder.md
- apps/studio/src-tauri/src/tool_approvals_tests.rs
