# remote.phones-ranged

- Status: active
- Since: unreleased
- Source: HAL-21565 (renderer plan HAL-21548, step 3d, with the board's addition: ranged reads, not whole lists)

Where the host gives a `RemoteControl`, Remote shall offer the paired phones as `RemotePhonesService`, newest pairing first, read by range or cursor as the app boundary reads a list (`app.ranged-lists`). When a phone is paired, renamed, connects, disconnects or is revoked, the service shall tell its listeners the change by id, with the new total, instead of the whole list. When nothing about the phones changed, such as when only the tunnel did, the service shall tell its listeners nothing. If the host's state fails before the first list, then starting the service shall fail with the host's error.

## Examples

- Given two paired phones, "Pixel 8" paired before "iPhone", when the first phone is read from position 0, then the page holds "iPhone", has total 2 and an `older` cursor.
- Given one paired phone, when a second phone is paired, then the listeners hear it added at position 0 with total 2, and nothing removed.
- Given one paired phone, when remote's tunnel changes and the phones don't, then the listeners hear nothing.
- Given a phone that is revoked, when the change comes, then the listeners hear its id removed with total 0.
