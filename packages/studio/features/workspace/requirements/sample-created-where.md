# workspace.sample-created-where

- Status: active
- Since: unreleased
- Source: first-run-flow R2 (HAL-7985); first-run gap G6 (HAL-22363, HAL-22375)

When the sample host creates the demo and names the folder it was created in, the workspace window shall show the toast "Created *name* in *folder*.", with *folder* the real folder's own name, and the trust record's failure after it when it wasn't saved. When the host names no folder, the toast stays "Created *name*" (`workspace.try-sample`). The desktop sample host shall name Documents, or the folder the person picked.

## Examples

- Given the host creates `Acme demo` in Documents, then the toast reads "Created Acme demo in Documents."
- Given the person picked the folder Projects, then the toast reads "Created Acme demo in Projects."
- Given the trust record wasn't saved, then the toast reads "Created Acme demo in Documents. Couldn't save trust: <reason>."
