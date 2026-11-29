# agent-host-client.sandbox-choice-native

- Status: draft
- Since: unreleased
- Source: HAL-21778 (Settings › Agent sandbox's Other options, HAL-21478); Liam's plan approval on HAL-21778

Where the shell answers a native choice (`studio.src-tauri.sandbox-choice-native`), the sandbox choice stand-in shall ask it together with the harnesses' host, for the choice, after choosing again and after a save, and shall put the two answers together: `active`, the setting and the `srt-wsl` backend from the harnesses' host, and the `srt` backend alone from the native answer, so no backend is listed twice. When one host doesn't answer, its backend shall be listed as `check-failed` with reason `did-not-start` and the error in `missing`, `active` shall be `null` when that host is the harnesses' host, and the setting shall come from the host that answered. When neither answers, it shall throw the harnesses' host's error. Where the shell answers no native choice, the harnesses' host's choice shall be the whole choice.

## Examples

- Given the harnesses' host in Halonic's WSL distro fails and the native host answers `srt` as `available`,
  when the page asks for the choice,
  then `srt-wsl` reads `check-failed`, `srt` reads `available`, and `active` is `null`.
- Given both hosts answer, and the native answer also lists `srt-wsl`,
  when the page asks for the choice,
  then `srt-wsl` and `active` are the harnesses' host's, and `srt` is the native host's.
- Given a saved choice of `srt`, where the shell answers no native choice,
  when the page asks for the choice,
  then it gets the one host's choice unchanged.
