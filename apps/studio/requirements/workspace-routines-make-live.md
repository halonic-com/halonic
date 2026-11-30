# studio.workspace-routines-make-live

- Status: active
- Since: unreleased
- Source: HAL-13215 (Tomas's half of the split); HAL-22201; flow-routines 3 (Run now's "Make live first" and "Make live and run"); `source-control.create-version-elsewhere`

When the desktop app gives the Routines feature a folder's routines, it shall give the routine's Make live, which opens source control's Create version with the routine's own file in it, alone once the workspace has a version and with every other changed item but private entries such as `.env` while it has none yet (a run reads the whole workspace at the newest version, `app.runs-read-latest-version`), and answers `made` once the version is created and `cancelled` when the person closed it without one. Where the app has no Create version to open, the routines shall have no Make live, so Run now's dialog offers neither "Make live first" nor "Make live and run".

## Examples

- Given Acme's hub with the routine `weekly-report`, when its Make live is used, then Create version opens with only `hubs/acme/workflows/routines/weekly-report.routine.yaml`, and Make live answers what Create version answered.
- Given a routine at the workspace's root, `daily`, then Create version opens with only `workflows/routines/daily.routine.yaml`.
- Given a workspace with history on and no version yet, where `weekly-report` and the workflow `reply` are both new, when `weekly-report`'s Make live is used, then Create version opens with both files, so the run Make live and run starts finds its workflow; a new `.envrc` among the changes is left out.
- Given the app has no Create version to open, then the routines have no Make live.
