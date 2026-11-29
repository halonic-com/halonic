# cloudflare-storage.work-files

- Status: active
- Since: unreleased
- Source: HAL-18240, plan v2 approved on the task

The rule of a cloud run's `/work` copy shall take, from a snapshot's file paths, only the files in the agent's working folder: a path that starts with the folder exactly and that `isInWorkingFolder` places in it. It shall refuse a working folder that `workingFolderProblem` refuses, such as one in `hubs/`. It shall leave out a file that `isCredentialFile` matches, a path with a part that is empty or starts with `.`, a path with a control character or `\`, and a path that clashes with an earlier one (by code unit) when letter case is ignored. It shall give each file it takes its name inside `/work`: its path without the working folder. The copy's caps shall be fixed: at most 1,048,576 bytes a file, 10,485,760 bytes in all and 2,000 files. A copy over a cap shall be described by counts and bytes only, never by a file's name.

Rationale: every user of a deployment can read what its runs copy, so the copy takes only what a local run's working folder holds, never a definition, a credential or a tool's settings folder, and an error that reaches a user names no file.

## Examples

- Given the working folder `files/agents/writer` and the paths `files/agents/writer/notes.md`, `files/agents/writer/.env`, `files/agents/writer/keys/prod.pem` and `hubs/acme/hub.yaml`, when the files are chosen, then only `notes.md` is taken and the `.env` and `prod.pem` paths are left out.
- Given the working folder `hubs/acme`, when the files are chosen, then it is refused.
- Given 2,001 files, or one file of 1,048,577 bytes, when the caps are checked, then the copy is over them, and the message gives counts and bytes but no file name.
