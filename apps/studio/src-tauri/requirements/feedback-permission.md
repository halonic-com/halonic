# studio.src-tauri.feedback-permission

- Status: draft
- Since: unreleased
- Source: HAL-18817 (plan OK by Liam on HAL-22271); sketch on HAL-18562 §4; builds on `studio.src-tauri.feedback-presses`; what the window shows in `feedback.permission`

When a press finds that macOS doesn't let Studio read the screen, the shell shall ask macOS nothing, refuse `start` as `no_permission`, and open the `feedback-permission` window, or bring it forward when it is open. The capability of that window shall grant only `plugin:feedback|permission_request`, `plugin:feedback|permission_settings`, `plugin:feedback|end` and `plugin:feedback|without_screenshot` (`studio.src-tauri.feedback-without-screenshot`), and no other window shall be granted the first two. The shell shall refuse any other window's call of those two commands as `not_the_permission_window`. When the explainer has focus and calls `plugin:feedback|permission_request`, the shell shall save the host setting `feedback.screenCaptureAsked` and ask macOS for Screen Recording, which may show the system's prompt, and answer `granted` only when a still can be taken now, otherwise `not_granted`. While the explainer doesn't have focus, the shell shall refuse it as `not_focused` and ask nothing. When the explainer calls `plugin:feedback|permission_settings`, the shell shall open Privacy & Security, Screen & System Audio Recording. Where Studio runs on Windows or Linux, the request shall answer `granted` and the settings command shall do nothing. The shell shall hand the window's page `feedback.screenCaptureAsked` and the saved shortcut as JSON before its scripts run, and shall use `feedback.screenCaptureAsked` for nothing else: every press shall read the permission itself. The command `plugin:feedback|end` shall close the window.

## Examples

- Given macOS where Screen Recording isn't allowed for Studio,
  when the person presses ⌘⇧F in Studio's window,
  then `start` is refused as `no_permission`, the explainer opens, and macOS shows no prompt.
- Given Studio's window, Halonic Inbox or the not-available window,
  when it calls `plugin:feedback|permission_request`,
  then it is refused as `not_the_permission_window` and macOS isn't asked.
- Given the explainer behind another app,
  when a script in its page calls `plugin:feedback|permission_request`,
  then it is refused as `not_focused` and macOS isn't asked.
- Given the explainer right after the person allowed Studio in the system's prompt,
  when Continue's request answers,
  then it answers `not_granted`, because macOS applies it once Studio restarts.
- Given a saved shortcut of `"};alert(1);//`,
  when the explainer opens,
  then its page reads that text as the shortcut and runs none of it.
