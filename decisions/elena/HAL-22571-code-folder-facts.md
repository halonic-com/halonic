# Decision: Studio opens a folder without workspace.yaml as a code folder

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22568, document `plan`, decisions 2, 5 and 6, approved by Liam (maintainer) on 1 Dec 2026; build task HAL-22571. Liam signs this note in review.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:7dH1LTv0d5awR44d2fJVeGj89ngzAu/Efw9XqknApAh22FgACOdmw0MwC4yDEXAfotXe7NSAw+dXlSoDVGDEBQ==

## What changes

`studio.folder-facts` (unreleased) drops "While Studio opens only workspace projects, the app shall give the kind as a workspace project with items." In its place: the kind comes from `folderLayoutOf` (a workspace project when `workspace.yaml` is at the folder's root, a code folder otherwise), and a code folder has items while loading its `.halonic/` gives at least one file of a registered kind. The kind and items are read on the same wakes as the folder's paths, and the last answer stays while a load fails. The Studio's own lists and engine services load the open folder with its layout, so a code folder's `.halonic/` items show in the Library, Messenger, Inbox and Runs.

So a folder without `workspace.yaml` shows Home, Code, Changes and Settings on the rail until it has items, then every entry, as `studio.desktop-rail-entries` already says.

No rule is taken away beyond the sentence the plan replaces.

Tests changed to follow, none weakened:
- Seven test fixtures that stood for a workspace project but had no `workspace.yaml` get one (`id: acme`): the shared agents and routines fixtures, and those of the agent sign-in, agent placement, workflow layout and Inbox requests tests, and the folder `start-studio.places` opens. Without it they now load, correctly, as code folders with no items.
- `workspace-requests.test.ts` "reads each file once" expects 4 reads instead of 3: the fixture holds 4 files now, and each is still read once. Asking the layout and loading share the one read of `workspace.yaml`.
- `studio-click-test`: the new step `code-folder-open` (requirement `studio-click-test.code-folder-open-step`) runs last, as it leaves the window on the code folder. So `file-review.test.ts` "comes last" now checks the file review step comes right before it, the last step on the demo; `code-changed-chip.test.ts` still checks it comes right after Code's Changed chip.

The Files view's problems (`workspace-files-host.ts`) keep loading as today; moving them comes in a follow-up, as that file is at the size limit.

## Covers

- studio.folder-facts
