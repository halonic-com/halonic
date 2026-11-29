# Decision: Runs always lists the Runs app's rows, in the window's list column from 900px

- Task: HAL-21158
- Approval: Liam picked option A on HAL-21626 (https://paperclip.halonic.com/HAL/issues/HAL-21626#comment-7c9b5976-2074-4521-a3e4-d9e27bf64e51), for HAL-21158; the list column itself was decided on HAL-21156. A team decision with no board card.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:U12b61rkgDrVDqUZE2TgpXhjq3NuvXF3mrOo6z6LsQZrewKFgalnSE868LPl4f4roRnmUJxUQuSNPselBAL+Ag==

## What changes

From a window 900px wide, the window draws the Runs list in its list column, and the Runs page is
the content pane alone, so Runs shows one list column instead of two. The window keeps the open
run for the tab, and the page names it to the shell, so the status bar still says
"Est. this run …".

The window's list column is fixed when the place is registered, so Runs now uses the two-column
layout everywhere (option A on HAL-21626). Without an agent host, the desktop app provides
`AllRunsService` with only the workspace's own runs. A Studio whose app provides none, such as a
served Studio, falls back to the feature's own feed of the workspace's runs. Rows are built in one
place either way: `workspaceRunSource` moved from `apps/studio` into the runs package. The old
full-width table page, `RunsView`, is no longer the Runs place's page. Nothing else used it, so it
is removed with `NoRuns`.

Requirements:

- `runs.list` is retired. Its page heading and sentence, status chips, Test runs and Workflow
  chips, day list, empty and failure lines no longer show on the Runs page. What replaces it:
  the Runs app's list (`runs.app-list`, `runs.run-groups`) in the list column, and the runs table
  (`runs.runs-table`) in the content pane, with its own "No runs yet" and loading rows. The
  sidebar's running dot moves into `runs.list-column`.
- `runs.list-announcements` is retired: the filters it read out are gone.
- `runs.list-column` says the list is in the window's list column from 900px, lists the
  workspace's runs alone without other sources, and the window keeps the open run.
- `runs.app-sources` no longer says the page shows the workspace's own list instead.
- `runs.sample-chip` loses the chip on a Runs list row, which the Runs page no longer draws; the
  Inbox wait card keeps it.
- `studio.commands-name-folder` loses the Runs list's `halonic run` and "No runs yet" lines.
- `studio-click-test.runs-filters` looks for the filters in the window's list column, where a
  wide window now draws the Runs list, instead of in the page.
- `runs.row-columns` keeps its row model's tests (`list/run-row.test.ts`); the three tests that
  drew the old page are removed with it.
- `studio.entry` keeps its tests unchanged, but they make one expect call fewer: `vi.waitFor`
  counts each try, and the Runs page now has its heading at once, so the places test's wait for
  a `main h1` on Runs most likely passes a try sooner.

The deleted test files tested only `RunsView`. `runs-page.test.tsx`'s test of the place and its
running dot moved to `runs-page-window.test.tsx`, which also checks the place's list column and
the workspace-only feed. The "Failed chip chosen" test in `run-notice-open.test.tsx` now checks
that Runs opens with Failed first. A follow-up task, HAL-21760, brings back what the old
page had and the new list lacks: a workflow's **See all** filter, the "how to start a run" lines
under "No runs yet", and test runs.

The Runs list's filters (`runs.app-filters`, #7053) stay as they are. While the window draws the
list, the list and the page are two views, so they share one set of filters, kept for the runs
feed they both show (`app/shared-filters.ts`, as Messenger's list and page share their state).

## Why

With a list column from the window and one inside the page, Runs showed two lists from 900px.
Without an agent host the list column had nothing to draw. Option A gives one design at every
width, where option B switched designs on resize and option C changed the shell's public
interface for one feature.

## Covers

- runs.list
- runs.list-announcements
- runs.list-column
- runs.app-sources
- runs.sample-chip
- runs.row-columns
- studio.commands-name-folder
- studio.entry
- studio-click-test.runs-filters
- packages/studio/features/runs/src/ui/runs-page.test.tsx
- packages/studio/features/runs/src/ui/runs-page-phone.test.tsx
- packages/studio/features/runs/src/ui/runs-page-announcements.test.tsx
- packages/studio/features/runs/src/ui/runs-page-sample.test.tsx
- packages/studio/features/runs/src/ui/runs-page-folder.test.tsx
