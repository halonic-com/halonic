# files.code-list-changed-chip

- Status: active
- Since: unreleased
- Source: HAL-21075; HAL-20742 SCREENS.md (final), "1. Code": the list column's chips All, Changed and Problems, picked by the board on 28 Nov 2026

Where Code's page shows its list column (`files.code-list-chips`) and the app gives the assistant's changes to review, the column shall show a **Changed** chip between **All** and **Problems**, with the number of files that have changes to review, read out as "<n> files to review" ("1 file to review" for one). While **Changed** is on, the tree shall list only those files, under their folders, and the search field shall search among them. While **Changed** is on and the search field is empty, every folder that holds a listed file shall show open, except one the person closed with the field empty, which shall stay closed until another chip is picked; picking **All** again shall leave the folders as they were before **Changed** was picked. When the assistant writes a file, or a change in a file is saved, accepted, rejected or undone, the chip's number and the files it lists shall follow. Until the first read of the files to review answers, after a read that fails, and when the column shows another workspace until its first read answers, the chip shall show no number. While **Changed** is on and the read found no file with changes to review, the column shall say "No changes to review." in place of the tree, in the status region that "No problems in your files." uses. While **Changed** is on and the files to review can't be read, the column shall say "Couldn't read the changes to review." with the reason in place of the tree, and offer **Try again**, which reads them again and shows "Checking…" until the read answers. While the first read is still out, or while the files to review name a file the tree doesn't list yet, the column shall show neither line nor an empty tree, and **Go to Files** in the content pane shall move the focus to the checked chip. Where the app gives no changes to review, the column shall show no **Changed** chip.

## Examples

- Given the assistant changed `src/checkout/refunds.ts` and `README.md`, and nothing else waits for review,
  when the person picks Changed,
  then the chip reads "Changed 2" and the tree lists `README.md`, `src`, `src/checkout` and `refunds.ts`, and no other file.
- Given Changed is on and `README.md` is the only file to review,
  when the person accepts its changes,
  then the column reads "No changes to review." and the chip's number is 0.
- Given the app can't read the review records,
  when the person picks Changed,
  then the column reads "Couldn't read the changes to review." with the reason, and Try again reads them again.
- Given the files to review haven't been read yet,
  when the person picks Changed,
  then the column says neither "No changes to review." nor that they can't be read.
