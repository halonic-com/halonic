# Decision: the Changed and Problems chips open the folders that hold the files they list

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21365 (the design reviewer's call after the post-merge look check of HAL-21355)
- Kind: user-visible

While **Changed** or **Problems** is on, every folder that holds a listed file shows open, as the
search does, so each file the chip counts is a visible row. Picking **All** again puts the folders
back as the person had them, and a folder closed by hand under the chip stays closed until another
chip is picked. Each of the two chip requirements gains one sentence for this; nothing else in them
changes. Tests that opened `src` and `src/checkout` by hand under a chip no longer do, since the
chip opens them; no assertion was removed, and new tests cover the open folders and the way back.

## Covers

- files.code-list-chips
- files.code-list-changed-chip
