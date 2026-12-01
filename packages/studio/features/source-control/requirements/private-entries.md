# source-control.private-entries

- Status: active
- Since: unreleased
- Source: HAL-22225 (from HAL-22224); HAL-22639 (the wording when only private entries are left); the VCS port's `commitVersion` and `isPrivateWorkspacePath` in `@halonicjs/ports`

The source control feature shall never list a private entry of the workspace (`.git`, `.studio`, `.env`, `.env.*` or `.envrc`, at any folder level) on the Changes page, whether a `.gitignore` lists it or not. When Create version is given a private entry, it shall leave that entry out of what it adds and records, and when every entry it is given is private, it shall record nothing and say "There is nothing to record: these files are private and never go in a version."

## Examples

- Given an untracked `.envrc` and a `sub/.env` that `sub/.gitignore` doesn't list,
  then the Changes page lists neither.
- Given Create version is asked for `notes.md`, `.envrc` and `sub/.env`,
  then the version holds `notes.md` alone.
- Given Create version is asked for `.envrc` and `sub/.env` only,
  then git isn't asked to add or record anything.
