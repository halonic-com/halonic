# feedback.in-app

- Status: active
- Since: unreleased
- Source: board request (26 Nov): the shortcut only in the focused window, the overlay inside it; the shell's commands in `studio.src-tauri.feedback-capture`; the Send feedback dialog in the same window (HAL-19528); the dialog without a screenshot after a refused press (HAL-22275, plan OK by Liam there)

While one of Studio's own windows on the desktop (Studio, Halonic Inbox, Halonic Messenger) is
focused, the Feedback feature shall hear the feedback shortcut in that window and only there, before
the rest of the window, including while the person types in a text field; nothing shall be
registered system-wide. The shortcut is the host setting `feedback.shortcut`, Ctrl+Shift+F (⌘⇧F on macOS) until
another is saved, matched by its physical key and exactly its modifiers; a saved shortcut that holds
none of Ctrl, Alt and ⌘ shall count as Ctrl+Shift+F. When the person presses it
and no overlay shows, the feature shall call `plugin:feedback|start` and, when the shell answers the
still's width and height, show the selection overlay (`feedback.overlay`) in that window. When the
shell refuses with `unavailable`, `no_permission` or `busy`, the feature shall show nothing. When
the shell refused that window's own press with `unavailable` or `no_permission` and then sends it
`feedback://without-screenshot`, because the person chose "Send without a screenshot" in the window
the shell showed (`feedback.unavailable`, `feedback.permission`), the feature shall show the Send
feedback dialog in that window without a crop: no crop box, no "Couldn't load the screenshot.", no
Select again, and the line with the app and window it was pressed in; its Send shall send the text
with no screenshot, so the task has no attachment. The feature shall hear that event only after
the window's own press was refused, once, and stop hearing it at the window's next press or when
the feature stops; it shall ignore it while a feedback shows or starts. When the shell has kept
the crop of the box selected on the overlay, the feature shall show the Send feedback dialog
(`feedback.send-window`) in that same window. While the dialog shows, a press shall leave it as it
is, with its text, and ask nothing of the shell. When the
person presses it while the overlay shows, the feature shall take the overlay away and call
`plugin:feedback|end`. When the overlay has shown for two minutes, the time the shell holds the
still, the feature shall take it away. The feature shall ignore a held key's repeats.

## Examples

- Given Studio's window on Windows,
  when the person presses Ctrl+Shift+F,
  then the shell is asked to start and the overlay shows in that window.
- Given Studio's window,
  when the person presses Shift+F, or Ctrl+F,
  then nothing is asked of the shell.
- Given the overlay showing,
  when the person presses Ctrl+Shift+F again,
  then the overlay goes away and the shell is asked to end.
- Given a saved shortcut `Shift+F`,
  when the person presses Shift+F, then Ctrl+Shift+F,
  then only Ctrl+Shift+F asks the shell to start.
- Given the overlay showing for two minutes,
  when no box was drawn,
  then the overlay goes away.
- Given the Send feedback dialog open with text typed,
  when the person presses Ctrl+Shift+F,
  then the dialog stays with its text, and the shell isn't asked to start.
- Given Studio's window on macOS,
  when the person presses ⌘⇧F and the shell answers `unavailable`,
  then no overlay shows.
- Given that press, and the person chose "Send without a screenshot" in the window that says capture isn't available,
  when the shell sends `feedback://without-screenshot`,
  then the Send feedback dialog shows with no crop, and Send sends a task with no attachment.
- Given a press the shell answered with a still,
  when the window hears `feedback://without-screenshot`,
  then no Send feedback dialog shows for it.
