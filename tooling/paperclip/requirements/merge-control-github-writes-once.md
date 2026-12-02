# paperclip.merge-control-github-writes-once

- Status: active
- Since: unreleased
- Source: HAL-18132 item 7, the part `paperclip.merge-control-restart` leaves out (Nora's review of #7523): merge control's own GitHub comments; and Julian's review of #7460: a label-noop reopen the limit refuses after its close leaves the pull request closed

The merge control pass shall end each comment it posts on a pull request with a hidden marker of the comment's key (`<!-- merge-control: <kind>#<number>@<head> -->`), the label-noop reopen's comment included.

If the merge control pass would post a comment whose key's marker is already in a comment on that pull request by the login merge control writes as, then it shall post no second comment and shall record the key as posted. A marker in anyone else's comment shall count for nothing, and with no such login set only the pass state counts.

If a label-noop reopen's comment is already posted on that head, then the merge control pass shall still close and reopen the pull request, without the comment.

When a label-noop reopen's close goes out and its reopen doesn't, the merge control pass shall keep the pull request as due in its state, and each later pass shall send only the reopen until it goes out or the pull request is open again.

If a due reopen's pull request is still closed 2 days after its close, then the merge control pass shall drop it and log `REOPEN_DUE_EXPIRED #<number>`.

## Examples

- Given a pass that posted the waiting-approval note on #5 and then lost its state save,
  when the next pass runs from the old state,
  then it finds the note's marker on #5 and posts no second note.
- Given a comment on #5 with the same marker by another login,
  when the pass runs,
  then it posts the note.
- Given a label-noop reopen whose close went out and whose reopen GitHub's limit refused,
  when the next pass runs and #5 isn't in the snapshot,
  then it sends only the reopen of #5.
- Given a due reopen of #5 and #5 open in the snapshot,
  when the pass runs,
  then it drops the due reopen and sends nothing for it.
