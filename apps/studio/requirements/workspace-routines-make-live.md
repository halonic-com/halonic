# studio.workspace-routines-make-live

- Status: active
- Since: unreleased
- Source: HAL-13215 (Tomas's half of the split); HAL-22201; HAL-22233; flow-routines 3 (Run now's "Make live first" and "Make live and run"); `source-control.create-version-elsewhere`

When the desktop app gives the Routines feature a folder's routines, it shall give the routine's Make live, which opens source control's Create version with the routine's own file in it, private entries such as `.env` always left out: while the workspace has no version yet, with every other changed item; once it has one, with the changed items in no version yet that the routine's run loads (its workflow, the workflows and agents it uses, their subagents, or the agent it runs and that agent's subagents, and the hub's or the workspace's other files, such as the hub's file), and with nothing else (a run reads the whole workspace at the newest version, `app.runs-read-latest-version`), and answers `made` once the version is created and `cancelled` when the person closed it without one. Where the app has no Create version to open, the routines shall have no Make live, so Run now's dialog offers neither "Make live first" nor "Make live and run".

## Examples

- Given Acme's hub with the routine `weekly-report`, which runs an agent every version has, when its Make live is used, then Create version opens with only `hubs/acme/workflows/routines/weekly-report.routine.yaml`, and Make live answers what Create version answered.
- Given a routine at the workspace's root, `daily`, then Create version opens with only `workflows/routines/daily.routine.yaml`.
- Given a workspace with history on and no version yet, where `weekly-report` and the workflow `reply` are both new, when `weekly-report`'s Make live is used, then Create version opens with both files, so the run Make live and run starts finds its workflow; a new `.envrc` among the changes is left out.
- Given the app has no Create version to open, then the routines have no Make live.
- Given a workspace whose only version holds the agent `analyst` (made live from its page), where the routine `briefing`, its workflow `brief`, which runs `analyst`, and Acme's hub file are new, when `briefing`'s Make live is used, then Create version opens with those three files; the new routine `weekly-report`, the new workflow `reply` and the new hub file of `beta` stay out.
- Given a workspace with a version, where `briefing`, its workflow `brief` and the agent `writer` are new, `brief` runs `writer` and then `analyst`, and `analyst` is changed, then Create version opens with the three new files and without `analyst`, which the run reads as the last version has it.
