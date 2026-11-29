# Decision: an item kind can bring a list column, and Code's page uses it

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21069 (Liam's decision on HAL-21068, option 2; plan approved on HAL-21069)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Y5S4Q7962tSYZB0C1pBLn/XABILujEGSriBpOMndLsjbLSZ/2dRI3SqGsrqdao2oAIxAIYrk2n9gWLIOUUT3DQ==

`shell.rail-frame` gets new lines and examples: an item kind can bring its own list column
(`ItemKindContribution.listColumn`), with the same contract as a place's. While the active tab shows an
item of such a kind, from 900px on the desktop, the window shows that list in its list column in place of
the places, and the item's page leaves its own list out (`listInFrame`). The open item is kept for each tab
under the item's location key, in the same store a place's uses.

`files.code-page` gets a line and examples: Code's page registers its tree as its kind's list column, so a
window 900px or wider shows one list column, not the places beside Code's own tree, and never the tree
twice with the Studio | Files switch on Files.

`studio-click-test.code-page-step` reads Code's list in the window's list column and its content pane in the
active tab's page, and requires exactly one file tree on screen (`NOT_ONE_LIST_COLUMN`). The Changed chip
step reads the same places; its parts test now finds Accept file in the active tab's content pane instead
of beside the list. Nothing else in the requirements changes, and no test was weakened or removed.

## Covers

- shell.rail-frame
- files.code-page
- studio-click-test.code-page-step
