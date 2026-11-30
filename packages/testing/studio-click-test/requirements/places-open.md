# studio-click-test.places-open

- Status: active
- Since: unreleased
- Source: HAL-18716 point 6 (the board's yes, 25 Nov), HAL-18870, HAL-20945, HAL-20989, HAL-20952

When the steps of `studio-click-test.try-it-steps` have run, the click test shall close a Settings dialog left open, open Inbox, Runs, Library and Changes in turn from the demo's Places list, and pass when each page shows its own text, read from the feature's words or UI file or the test that pins it: the Inbox's New request, the Runs app's summary line, either "No runs yet today." (a fresh install's demo has no run) or one starting "Today: " (a Paperclip account still connected from an earlier step lists its runs), the Library's Skills sentence, and any of the Changes page's states except its load failure. When Runs shows its text, the click test shall widen the window to 1280 × 800, where the Runs page has room for its content pane, require the runs table's "All runs" there (`runs.runs-table`), and give the window its size back. When Changes shows a state other than "Keep a history of your work" or "Halonic needs git to keep versions.", which have no content pane, the click test shall do the same and require the content pane's `h2` "Changes" there (`source-control.list-column`). It shall check every place even after one fails, fail with the first failure's code, the place's load-failure line's code when the page shows it, `NO_RUNS_WIDE_PAGE` when the wide window doesn't show "All runs", `NO_CHANGES_WIDE_PAGE` when it doesn't show the `h2` "Changes", `NO_WIDE_WINDOW` when the window can't be made wide, `WINDOW_NOT_RESTORED` when it can't be given its size back, else `NO_<PLACE>_PAGE`, and name every failing place in the note.

## Examples

- Given the demo, where every place shows its page,
  then the places step passes.
- Given a connected Paperclip account, whose Runs page says "Today: 1 run · 0 failed" and shows "All runs" in a wide window,
  then the places step passes.
- Given an Inbox that says "Couldn't load the Inbox" and a Changes page that shows only its heading,
  then the places step fails as `INBOX_LOAD_FAILED`, and its note names Inbox and Changes.
- Given a Runs page that shows "No runs yet today." but no content pane in a 1280 × 800 window,
  then the places step fails as `NO_RUNS_WIDE_PAGE`, its note says "Runs, in a wide window:", and the window gets its 800 × 600 size back.
- Given a Changes page that shows "Since your last version" but no `h2` "Changes" in a 1280 × 800 window,
  then the places step fails as `NO_CHANGES_WIDE_PAGE`, and the window gets its 800 × 600 size back.
- Given a Changes page that shows "Keep a history of your work",
  then the places step doesn't widen the window for Changes.
- Given a Places list without Inbox,
  then the places step fails as `NO_INBOX_PAGE`, and still tries the others.
- Given a page text copied from a file that no longer holds it,
  then the package's own tests fail.
