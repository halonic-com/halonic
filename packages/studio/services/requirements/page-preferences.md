# services.page-preferences

- Status: draft
- Since: unreleased
- Source: HAL-21555 (step 2a of the renderer plan on HAL-21548)

When a workspace's services are built in a page with browser storage, the services shall have the device's `PreferenceStore` (`preferenceStoreKey`), which reads and writes the page's browser storage under the same keys and values, so a value a feature kept there before is still read, and which tells its subscribers the key another window changed, or `null` when another window cleared the storage. When the page has no browser storage, or reading it throws, the services shall provide none, and the error shall be logged.

## Examples

- Given a page whose browser storage holds `halonic.messenger.activity-open` as `closed`,
  when a workspace opens,
  then its `PreferenceStore` reads `closed` for that key.
- Given a workspace's `PreferenceStore` with a subscriber,
  when another window changes `halonic.inbox.read`, and then clears the storage,
  then the subscriber is told `halonic.inbox.read`, then `null`.
- Given a page whose browser storage is turned off,
  when a workspace opens,
  then no `PreferenceStore` is provided.
