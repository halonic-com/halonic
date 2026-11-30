# studio.src-tauri.feedback-without-screenshot

- Status: draft
- Since: unreleased
- Source: HAL-22275 (plan OK by Liam there); sketch on HAL-18562 §4; builds on `studio.src-tauri.feedback-presses` and `studio.src-tauri.feedback-permission`; what the windows and the dialog show in `feedback.unavailable`, `feedback.permission` and `feedback.in-app`

When a press is refused as `unavailable` or `no_permission`, the shell shall remember the label of the Studio window the shortcut was pressed in, in place of any window remembered before; a press that takes a still, and `plugin:feedback|end`, shall forget it. When the `feedback-unavailable` or `feedback-permission` window calls `plugin:feedback|without_screenshot`, the shell shall take the remembered label out, close both small windows, end what is held, bring that Studio window forward and send it the event `feedback://without-screenshot` with no payload, to that window only. The shell shall read the caller's label from the calling webview, never from an argument, and shall refuse any other caller as `not_a_feedback_window` and leave the remembered label as it is. When no label is remembered, the shell shall answer `gone` and do nothing. When the remembered window has closed, the shell shall answer `gone` and end the feedback. The shell shall send the small windows nothing back. Only the capabilities of the `feedback-unavailable` and `feedback-permission` windows shall grant `plugin:feedback|without_screenshot`, and no capability shall let a page emit events.

## Examples

- Given macOS 13, where no still can be taken, and the person pressed the shortcut in Halonic Inbox,
  when the not-available window calls `plugin:feedback|without_screenshot`,
  then both small windows close, Halonic Inbox comes forward and only its page hears `feedback://without-screenshot`.
- Given that call answered,
  when the window calls it again,
  then it answers `gone` and nothing is sent.
- Given Studio's main window,
  when its page calls `plugin:feedback|without_screenshot`,
  then it is refused as `not_a_feedback_window` and the remembered window stays as it was.
- Given the person closed Halonic Messenger after its press was refused,
  when the explainer calls `plugin:feedback|without_screenshot`,
  then it answers `gone` and the feedback ends.
