# Decision: a code folder's `.halonic/` holds its items

- Approval: HAL-22568, plan approved by Liam (decisions 3, 4, 5 and 8); Liam signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:KgbhmvsofR5rlwKQowO6vQfASUyk9axsCt5CcaBO75mz1jTZxv0INtFSSDk1LlO0nH6ZOcfxhL+a8AeZAJv1Bg==

## What changes

`format.reserved-folder` gains the code-folder case: in a folder without `workspace.yaml` at its
root, the root `.halonic/` holds the folder's items, and only Halonic's own-data folders
(`review`, `proposals`, `briefs`, `staging`, now listed as `OWN_DATA_FOLDERS`) and each hub's own
`.halonic/` stay reserved. One example names the list.

`workspace.load` gains one sentence: with `layout: "code-folder"` the loader reads the folder's
`.halonic/` as the new `workspace.code-folder-items` says; without a layout it reads a workspace
project as before.

## Why

The rail flows (HAL-20673, lines 18–19) need a code folder to have items. The approved plan keeps
them in the folder's `.halonic/`, laid out as a project's root. Nothing changes for a workspace
project: its root `.halonic/` is still never read, and every existing test of both requirements
stays as it is.

## Covers

- format.reserved-folder
- workspace.load
