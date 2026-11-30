# deploy.work-files-check

- Status: active
- Since: unreleased
- Source: HAL-18240, plan v2 approved on the task

The deploy shall check, before it creates anything, the working folder of each agent on a harness the Worker runs (today only `claude-code`) in the snapshot by the rule cloud runs copy `/work` with (`cloudflare-storage.work-files`). It shall not check the folder of an agent on another harness, such as `codex` or `opencode`, because no cloud run copies it. When a folder is over the copy's caps, the deploy shall fail with `work-files-over-cap`, naming the folder and its three largest files with their sizes. It shall check only the files the snapshot keeps: a path the snapshot drops as private is neither counted against the caps nor named. When the copy leaves files of a folder out, the deploy shall go on and give the deployer one warning for the folder, naming those files by path.

Rationale: the deployer learns of a folder too big for a cloud run before the deploy, not from a failed run, and learns which files a cloud run won't have. The deployer may see the files' names; a run's user doesn't.

## Examples

- Given an agent `writer` whose working folder holds `notes.md`, `.drafts.md` and `keys/prod.pem`, when the workspace is deployed, then the deploy gives one warning naming the `.drafts.md` and `prod.pem` paths.
- Given a working folder that holds `notes.md`, a private `big~1.md` of 1,048,577 bytes and `.git/config`, when the workspace is deployed, then the deploy goes on and gives no warning.
- Given a working folder with a file of 1,048,577 bytes, when the workspace is deployed, then the deploy fails with `work-files-over-cap` and names that file first, before any resource is created.
- Given a `codex` agent `coder` whose working folder holds a file of 1,048,577 bytes, when the workspace is deployed, then the deploy goes on and gives no warning for it.
