# studio.workspace-file-review

- Status: active
- Since: unreleased
- Source: HAL-21350 (follow-up of HAL-21075); AI changes 1.2, "In a file" (T14 PR 15); review panel notes 1 and 4

When the Files feature asks the desktop app for the assistant's changes to review in a file, the app shall read them from the workspace's review service and give one part per run of changed lines from the file with every open change rejected to the saved file, each with the 1-based line of the saved file where it starts, how many lines the assistant added there and the lines it removed, and whether the assistant created the file. A file without changes to review, and a file the assistant deleted, shall have none. Accept and Reject of one part shall decide only that part, passing back the reading it came from, so a part read before the file changed decides nothing and answers `stale`; Accept all and Reject all shall decide the whole file. Reject all of a file that changed outside Halonic since Halonic last saw it, and Accept or Reject of one part read after that change, shall answer `held` and decide nothing; Accept all of such a file shall decide it and leave the file as it is. A decision that was done shall offer an undo that puts it back as it was, except that the undo of Accept all of such a file shall answer `held` and change nothing. When the feature asks for the files with changes to review, the app shall give their paths, sorted, without the files the assistant deleted. The app shall tell the feature each time the review service reports a change to a file it watches, and not for other files, and each time it reports a change to any file to whoever watches them all.

## Examples

- Given the assistant changed line 2 of `notes/acme.md` from "Old line" to "New line",
  when the feature reads the file's changes,
  then it gets one part at line 2 that adds 1 line and removed "Old line".
- Given that part,
  when the person rejects it,
  then the file has "Old line" again and has no changes to review.
- Given that part and a file changed by the assistant again since it was read,
  when the person accepts the part from the old reading,
  then nothing is decided and the answer is `stale`.
- Given the assistant changed lines 2 and 4 of `notes/acme.md`,
  when the person rejects the second part,
  then line 4 has its text from before and line 2 is still to review.
- Given a file the assistant changed, then changed outside Halonic,
  when the person rejects all of it, or accepts one part read after that change,
  the answer is `held` and the file stays as it is;
  when they accept all of it, the change is decided, the file stays as it is and nothing is left
  to review, and its undo answers `held` and changes nothing.
- Given the person accepted all of a file's changes,
  when they undo,
  then the changes are to review again.
- Given the assistant changed `notes/acme.md` and deleted `notes/old.md`,
  when the feature asks for the files to review,
  then it gets `notes/acme.md` only.
- Given the feature watches `notes/acme.md`,
  when the assistant changes `notes/other.md`,
  then the feature isn't told for `notes/acme.md`, and whoever watches all files is.
