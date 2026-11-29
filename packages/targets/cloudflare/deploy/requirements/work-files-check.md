# deploy.work-files-check

- Status: active
- Since: unreleased
- Source: HAL-18240, plan v2 approved on the task

Before it creates anything, the deploy shall check each harness agent's working folder in the snapshot by the rule cloud runs copy `/work` with (`cloudflare-storage.work-files`). When a folder is over the copy's caps, the deploy shall fail with `work-files-over-cap`, naming the folder and its three largest files with their sizes. When the copy leaves files of a folder out, the deploy shall go on and give the deployer one warning for the folder, naming those files by path.

Rationale: the deployer learns of a folder too big for a cloud run before the deploy, not from a failed run, and learns which files a cloud run won't have. The deployer may see the files' names; a run's user doesn't.

## Examples

- Given an agent `writer` whose working folder holds `notes.md`, `.env` and `keys/prod.pem`, when the workspace is deployed, then the deploy gives one warning naming the `.env` and `prod.pem` paths.
- Given a working folder with a file of 1,048,577 bytes, when the workspace is deployed, then the deploy fails with `work-files-over-cap` and names that file first.
