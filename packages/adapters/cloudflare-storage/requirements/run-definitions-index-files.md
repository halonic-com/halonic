# cloudflare-storage.run-definitions-index-files

- Status: active
- Since: unreleased
- Source: HAL-21369 (option 1 of HAL-21368: the Worker's bridge services read the parsed files from the index, so the Worker bundle gets no YAML parser)

When `halonic deploy` writes the run-definitions index (`cloudflare-storage.run-definitions-index`), it shall also write, in format 2, the parsed `provider`, `models`, `hub` and `workspace` files of the loaded workspace, each as its path, kind, hub folder and parsed value, in the loader's order, and no file of any other kind. A provider file shall carry its key's secret name only, never a key value: a provider file the loader refuses for holding a key isn't written. `readRunDefinitionsIndex` shall give these files back with the hubs.

`readRunDefinitionsIndex` shall refuse with a `DefinitionSnapshotError` an index holding a file of any other kind, with a message that names the kind, and an index in format 1, which carried no files, with a message that says to run `halonic deploy` again.

## Examples

- Given an `acme` workspace with a provider, a models file, a hub and an agent,
  when it is written as a snapshot and its index is read back,
  then the index holds the provider, models, hub and workspace files as the loader parsed them, and not the agent.
- Given a provider file that names its key's secret `anthropic-key`, and another with a key pasted into its options,
  when the snapshot is written,
  then the index holds `anthropic-key` and not the pasted key.
- Given an index holding an `agent` file,
  when `readRunDefinitionsIndex` reads it,
  then it fails with a `DefinitionSnapshotError` that names the kind `agent`.
- Given an index in format 1,
  when `readRunDefinitionsIndex` reads it,
  then it fails with a `DefinitionSnapshotError` that says to run `halonic deploy` again.
