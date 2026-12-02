# paperclip.settings-schema-compatible

- Status: active
- Since: unreleased
- Source: HAL-18132 item 9 (settings that survive an upgrade); the seats plugin's settings were found empty after the 25 Nov upgrade (HAL-18334)

The Paperclip host keeps a plugin's settings and checks them against the installed manifest's settings schema, so an upgrade loses a saved value when the schema drops or renames its key, changes its type, or adds a required key with no default. `src/plugin/settings-schema.released.json` holds the settings of the Agent tools and seats plugins by path (`repos`, `chiefLine.enabled`, `seats[].id`), with each key's type, whether it is required and has a default, its enum values and an array's item type. Builds of `main` can ship without a version bump, so the copy follows `main`, not a release.

The package's tests shall fail when a manifest's settings schema has lost a key in the copy, has given it another type or item type, allows fewer enum values than the copy, or requires a key with no default that a saved setting can already hold, a key that lost its default included.

The package's tests shall fail when a manifest's settings schema has a key the copy lacks or records with another type, item type, enum values, required flag or default, naming the key and the command that updates the copy.

The package's tests shall not compare patterns, length or number bounds, or the type of a secret reference.

The package's tests shall not count a lost setting when a manifest's settings schema only adds optional keys, required keys with a default, required keys inside a new optional object, or enum values.

When a pull request adds a setting or changes how one is recorded, the same pull request shall update the copy with `pnpm --filter @halonicjs/tooling-paperclip released-settings-schema`.

When a setting is renamed or dropped on purpose, the same pull request shall add a migration that copies the old value across and shall update the copy with the same command.

## Examples

- Given a released copy with `dryRun`,
  when a manifest drops `dryRun`,
  then the test fails naming `dryRun`.
- Given a released copy with `repos`,
  when a manifest adds an optional `mergerLogin` and the same pull request adds it to the copy,
  then the test passes.
- Given a released copy with `seats[].id` required,
  when a manifest also requires `seats[].role` with no default,
  then the test fails naming `seats[].role`.
- Given a copy with `repos` and a manifest that adds `mergerLogin`,
  when the copy isn't updated,
  then the test fails naming `mergerLogin` and the command.
- Given a copy where `mode` allows `off`, `shadow` and `act`,
  when a manifest drops `shadow`,
  then the test fails naming `mode` and `shadow`.
- Given a copy where `mode` allows `off`, `shadow` and `act`,
  when a manifest adds `dry` and the copy isn't updated,
  then the test fails naming `mode`.
