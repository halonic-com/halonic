# @halonicjs/studio-feature-source-control

The Studio's Changes: what changed in the workspace since its last version, What changed and its undo, Create version, History, sharing and Get updates, on desktop and phone. It reads and writes the open workspace's history through `ChangesSourceService`, which the app provides from the shell's `git` command.

- **Layer:** studio
- **Owner:** elena
- **Public API:** `@halonicjs/studio-feature-source-control` (the feature) and `@halonicjs/studio-feature-source-control/api`

## Example

```ts
import { ChangesSourceService } from "@halonicjs/studio-feature-source-control/api";

const source = context.services.get(ChangesSourceService);
await source.read();
// { kind: "ready", changes: [{ path: "hubs/sales/hub.yaml", status: "modified", staged: false }] }
// or { kind: "not-a-repository" }, or { kind: "no-git" }
```

## Create version from another feature

`VersionDialogService` opens Create version with only some items in it, over whatever page is open, for the agent page's "Review and make live" and a run dialog's "Make live first" (requirement `source-control.create-version-elsewhere`). "Who should versions be from?" comes first when the workspace has no name or email for versions. The answer comes when the dialog closes: `"made"` once the version is created, else `"cancelled"`, also at once when the folder has no history.

```ts
import { VersionDialogService } from "@halonicjs/studio-feature-source-control/api";

const outcome = await context.services.get(VersionDialogService).open(["agents/triage.agent.yaml"]);
if (outcome === "made") startRun();
```

The feature's dialog host draws this dialog; the Changes page draws only the Create version it opened itself, so the dialog never shows twice.

## The Changes page

The feature keeps one `ChangesList` per open workspace, from `ChangesSourceService`. The Changes place's page and the sidebar's count ("Changes, 3 changes", nothing at zero) read it, so they change together (requirement `source-control.changes-page`). The list reads again when the window comes to the front and when a workspace file changes, and a read that fails later keeps what the page showed.

The page shows one of these, by what the last read said:

| Read | The page says |
| --- | --- |
| first read still working | skeleton rows, "Loading changes", after 300 ms |
| first read failed | "Couldn't load changes", the reason, Try again |
| `not-a-repository` | "Keep a history of your work", **Turn on history** (adds `.studio/` to `.gitignore`, then `git init`) |
| `no-git` | "Halonic needs git to keep versions.", How to install git, **Check again** |
| `nested-repository` | an info note: "Your folder is part of a larger git repository, so Halonic can't show its changes here. See them with git.", no button (the shell refuses git there with `folder_not_opened`) |
| `ready`, nothing changed | "Nothing has changed since your last version." |
| `ready`, files changed | the list of changed items, then History |

## What the feature does

Each part has its own requirement in `requirements/`; the file name is the part after `source-control.`.

- **The list** (`change-list`): one row per changed item with its icon, name and one sentence; files no kind places are under "Other files". Each row has a ⋮ with Open and **Undo these changes**. A Ctrl-click, a Cmd-click or a middle click on an agent's, a workflow's or a routine's row opens that item in a new tab, the item ⋮ Open opens (`change-list-new-tab`), and so does Ctrl Enter (⌘ Enter on a Mac) on the focused row (`change-list-new-tab-key`); on a row under "Other files" they open nothing, and a version's row in History isn't covered. The list draws 200 rows, then "and N more".
- **Layout** (`list-column`): on the desktop, for a repository it read (and under a first read's skeleton), the page is a list column of the kit's size beside a content pane. The pane shows one thing at a time: the open item's What changed, a version picked in History, or Get updates' choices, and otherwise "Changes" with how many items changed. A folder without history, a computer without git, a folder inside a larger repository and a failed first read keep one page over the whole width.
- **What changed** (`whats-changed-page`, `changed-words`, `cant-describe`, `line-diff`): a row opens What changed with **Undo these changes** and Open, in the content pane on the desktop (on a phone, see Phone). Each change is put in words with CHANGED, ADDED or REMOVED and before → after; Advanced shows the line diff. A file Halonic can't put in words gets one label and Advanced open.
- **Undo** (`discard`): every undo happens at once, keeps a copy in `.studio/` first and offers **Undo** in the toast. When a file fails, the files already put back are rolled back, newest first; only when that roll-back fails too does a warning Callout list what is still changed, with Try again.
- **Create version** (`create-version`, `create-version-share`, `identity`): a dialog with an offered name, notes and what's in it, Ctrl+Enter to create. With a place to share to, **Share with your team right away** shares the new version too, and the choice is remembered for the folder. Before the first version of a workspace with no name or email, **Who should versions be from?** asks for both and saves them in the workspace's own git config.
- **History** (`history`, `history-page`, `history-not-shared`, `history-restore`, `history-go-back`): the newest 20 versions that touch the workspace folder, grouped by day, with Show more and each version's details. A version's items each offer **Restore just this**, and **Go back to this version** first keeps what isn't in a version yet as "Before going back". Both write through the same copy-first undo.
- **Sharing** (`share-address`, `share-versions`): with no remote, "Only on this computer" and **Add where to share** (one git address, which becomes `origin`). With one, the strip says how many versions aren't shared yet and offers **Share**, or "Up to date", or "Couldn't check for updates". Push is never forced.
- **Get updates** (`get-updates`, `get-updates-per-item`): brings in the shared copy's newer versions when only it is ahead, and the toast names who recorded them ("Got 2 versions from Sam"). When both sides are ahead, the merge starts without touching a file, and the person picks Keep mine, Use Sam's (the teammate's name) or Keep both per item.
- **Phone** (`changes-phone`, `whats-changed-phone`): the same page in one column. History shows the newest 5 and See all history, rows carry chevrons and a **Not shared yet** chip, and What changed and a version each open as a page on the phone's stack with a bottom bar, named in the top bar, whose Back returns to the list. Get updates' choices open as their own page with Back to Changes and a bottom bar.

## Not here yet

Each comes in its own pull request under HAL-1302: who changed an item and when, the tests line in Create version, and the developer view's stage, commit box and branch picker.

The checklist's browser demo state ("History needs the desktop app.") has no place to show: the only Studio in a browser is the served one (`studio.served-workspace`), which has no Changes place.
