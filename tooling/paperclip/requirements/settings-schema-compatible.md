# paperclip.settings-schema-compatible

- Status: active
- Since: unreleased
- Source: HAL-18132 item 9 (settings that survive an upgrade); the seats plugin's settings were found empty after the 25 Nov upgrade (HAL-18334)

The Paperclip host keeps a plugin's settings and checks them against the installed manifest's settings schema, so an upgrade loses a saved value when the schema drops or renames its key, changes its type, or adds a required key with no default. `src/plugin/settings-schema.released.json` holds the settings of the Agent tools and seats plugins as last released, by path (`repos`, `chiefLine.enabled`, `seats[].id`).

The package's tests shall fail when a manifest's settings schema has lost a released key, has given a released key another type, or requires a key with no default that a saved setting can already hold.

The package's tests shall pass when a manifest's settings schema only adds optional keys, required keys with a default, or required keys inside a new optional object.

When a setting is renamed on purpose, the same pull request shall add a migration that copies the old value across and shall update the released copy with `pnpm --filter @halonicjs/tooling-paperclip released-settings-schema`.

When a version of either plugin is released, the released copy shall be updated with the same command.

## Examples

- Given a released copy with `dryRun`,
  when a manifest drops `dryRun`,
  then the test fails naming `dryRun`.
- Given a released copy with `repos`,
  when a manifest adds an optional `mergerLogin`,
  then the test passes.
- Given a released copy with `seats[].id` required,
  when a manifest also requires `seats[].role` with no default,
  then the test fails naming `seats[].role`.
