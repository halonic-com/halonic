//! Settings › Agent sandbox's **Set up the sandbox** for Halonic's WSL
//! distro (HAL-16765): the shell runs the WSL setup from the Windows side,
//! as the host beside it started once with `--wsl-setup`. With no distro the
//! host in it can't start, so it can't be asked to set the distro up.
//!
//! The page names nothing: it calls `sandbox_wsl_setup` with only a channel
//! for the download's progress. The shell picks the host beside the app, the
//! profile folder and the app itself as the command that resumes the setup
//! after a restart. First it finds or downloads the image and the runtime by
//! their pins (HAL-20593, `sandbox_wsl_setup_parts.rs`) and passes the
//! image's SHA-256, which the setup checks the imported bytes against. When
//! the setup is done, the shell deletes the downloaded image and starts the
//! host in the new distro, which installs the runtime into it.

// Only Windows runs the setup; elsewhere only the tests use it.
#[cfg_attr(not(windows), allow(dead_code))]
#[path = "sandbox_wsl_setup_parts.rs"]
mod parts;

use serde::Serialize;
#[cfg(windows)]
use tauri::Manager;
use tauri::{AppHandle, Runtime};

use halonic_agent_host::WslSetupEnd;
#[cfg(windows)]
use halonic_agent_host::{WslSetupRun, WslSetupRuns};

/// How the setup ended, for the page.
// Only Windows runs the setup; elsewhere the command refuses.
#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(tag = "outcome", rename_all = "snake_case")]
pub enum WslSetupAnswer {
    /// The distro is set up and the host started in it.
    Done,
    /// Windows must restart before the setup can go on.
    RestartNeeded,
    /// The person turned Windows' prompt down, or closed it.
    Cancelled,
    /// The setup, or the host's start after it, failed. `reason` is a code of
    /// the sandbox port's list, `code` the setup's own when it gave one;
    /// `details` is for **Copy details** only.
    Failed {
        reason: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        code: Option<String>,
        details: String,
    },
    /// The setup still ran after five minutes; it is left to finish.
    TimedOut,
    /// A setup started earlier still runs, so no other started.
    StillRunning,
    /// This build has neither the distro's image nor its pin, so nothing
    /// started.
    ImageMissing,
    /// A sandbox part couldn't be downloaded or read, offline among others,
    /// so nothing started. `part` is `image` or `runtime`; `details` is for
    /// **Copy details** only.
    DownloadFailed { part: String, details: String },
    /// The host beside the app didn't start, and why.
    NotStarted { details: String },
    /// The setup ended without saying how, with its exit code if it had one.
    Unanswered {
        #[serde(rename = "exitCode", skip_serializing_if = "Option::is_none")]
        exit_code: Option<i32>,
    },
}

/// How long the shell waits for the setup, as for `sandbox_elevate` and the
/// section's own limit (`SETUP_LIMIT_MINUTES`): change them together.
#[cfg(windows)]
const LIMIT: std::time::Duration = std::time::Duration::from_secs(5 * 60);

/// The one run of the setup at a time, on Windows. Its downloads share the
/// runtime update's locks (`crate::agent_host::part_locks`), so one part
/// never downloads twice at once.
#[cfg(windows)]
#[derive(Default)]
pub struct WslSetupState(WslSetupRuns);

/// Whether the page offers the WSL setup: on Windows, when the host the
/// shell starts runs in Halonic's distro, as it does with no saved choice or
/// with `srt-wsl`.
#[tauri::command]
pub async fn sandbox_wsl_setup_offered<R: Runtime>(app: AppHandle<R>) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        cfg!(windows) && crate::agent_host::host_runs_in_distro(&app)
    })
    .await
    .unwrap_or(false)
}

/// Finds or downloads the sandbox parts, telling `progress` how the
/// download goes, then runs the WSL setup and waits at most five minutes for
/// it; once it is done, starts the host in the distro. Windows only, and
/// only where the host runs in the distro.
#[tauri::command]
pub async fn sandbox_wsl_setup<R: Runtime>(
    app: AppHandle<R>,
    progress: tauri::ipc::Channel<parts::PartDownload>,
) -> Result<WslSetupAnswer, String> {
    #[cfg(windows)]
    {
        let run_app = app.clone();
        let answer = tauri::async_runtime::spawn_blocking(move || run_setup(&run_app, progress))
            .await
            .map_err(|error| error.to_string())??;
        let answer = if answer == WslSetupAnswer::Done {
            match crate::agent_host::start_host_after_setup(&app).await {
                Ok(()) => WslSetupAnswer::Done,
                Err((reason, message)) => host_refused(reason, message),
            }
        } else {
            answer
        };
        if let Some(line) = ending_log_line(&answer) {
            halonic_shell_log::record("wsl", line);
        }
        Ok(answer)
    }
    #[cfg(not(windows))]
    {
        let _ = (app, progress);
        Err("only Windows has a WSL setup".to_owned())
    }
}

/// Runs the setup with the shell's own arguments, or answers why it can't.
#[cfg(windows)]
fn run_setup<R: Runtime>(
    app: &AppHandle<R>,
    progress: tauri::ipc::Channel<parts::PartDownload>,
) -> Result<WslSetupAnswer, String> {
    use std::path::Path;

    use halonic_agent_host::parts::{PartKind, parts_folder, remove_installed};
    use halonic_agent_host::{executable_beside, resume_command, wsl_setup_command};

    if !crate::agent_host::host_runs_in_distro(app) {
        return Err("the sandbox choice doesn't use Halonic's WSL distro".to_owned());
    }
    let profile = crate::profile::cli_profile(app).map_err(|problem| problem.to_string())?;
    let shell = std::env::current_exe()
        .map_err(|error| format!("the app's folder isn't known: {error}"))?;
    let beside = shell
        .parent()
        .ok_or_else(|| "the app has no folder".to_owned())?;
    let parts = parts_folder(Path::new(&profile.root));
    let state = app.state::<WslSetupState>();
    let locks = crate::agent_host::part_locks(app);
    let image = match parts::prepare(app, beside, &parts, locks, progress) {
        Ok(image) => image,
        Err(answer) => return Ok(answer),
    };
    let host = executable_beside(&shell).map_err(|error| error.to_string())?;
    let command = wsl_setup_command(
        &host,
        Path::new(&profile.root),
        &image.path,
        &image.sha256,
        &resume_command(&shell),
    );
    let answer = answer_of(state.0.run(command, LIMIT));
    // Only once the distro is imported: a restart or a failure needs the
    // image again. "Set up again" downloads it anew.
    if answer == WslSetupAnswer::Done
        && let Some(pin) = &image.downloaded
        && let Err(error) = remove_installed(&parts, PartKind::Image, pin)
    {
        halonic_shell_log::record("wsl", format!("the downloaded image stays: {error}"));
    }
    Ok(answer)
}

/// The page's answer for a run.
#[cfg(windows)]
fn answer_of(run: WslSetupRun) -> WslSetupAnswer {
    match run {
        WslSetupRun::Ended(end) => answer_of_end(end),
        WslSetupRun::TimedOut => WslSetupAnswer::TimedOut,
        WslSetupRun::StillRunning => WslSetupAnswer::StillRunning,
        WslSetupRun::NotStarted(details) => WslSetupAnswer::NotStarted { details },
        WslSetupRun::Unreadable(exit_code) => WslSetupAnswer::Unanswered { exit_code },
    }
}

/// The page's answer for how the setup said it ended.
#[cfg_attr(not(windows), allow(dead_code))]
fn answer_of_end(end: WslSetupEnd) -> WslSetupAnswer {
    match end {
        WslSetupEnd::Done => WslSetupAnswer::Done,
        WslSetupEnd::RestartNeeded => WslSetupAnswer::RestartNeeded,
        WslSetupEnd::Cancelled => WslSetupAnswer::Cancelled,
        WslSetupEnd::Blocked { reason, detail } => WslSetupAnswer::Failed {
            reason,
            code: None,
            details: detail,
        },
        WslSetupEnd::Failed {
            reason,
            code,
            detail,
        } => WslSetupAnswer::Failed {
            reason,
            code: Some(code),
            details: detail,
        },
        // Neither is the person's to fix: the page offers Copy details.
        WslSetupEnd::Refused { code, detail } => WslSetupAnswer::Failed {
            reason: "other".to_owned(),
            code: Some(code),
            details: detail,
        },
        WslSetupEnd::Error { detail } => WslSetupAnswer::Failed {
            reason: "other".to_owned(),
            code: Some("error".to_owned()),
            details: detail,
        },
    }
}

/// The answer when the host didn't start in the new distro: its sandbox
/// reason, such as `runtime-missing`, or `other`.
#[cfg_attr(not(windows), allow(dead_code))]
fn host_refused(reason: Option<&'static str>, message: String) -> WslSetupAnswer {
    WslSetupAnswer::Failed {
        reason: reason.unwrap_or("other").to_owned(),
        code: None,
        details: message,
    }
}

/// The log's line for how the setup ended, `None` when it is done. The page
/// shows the reason only; the code and details are what support needs.
#[cfg_attr(not(windows), allow(dead_code))]
fn ending_log_line(answer: &WslSetupAnswer) -> Option<String> {
    if *answer == WslSetupAnswer::Done {
        return None;
    }
    let said = serde_json::to_string(answer)
        .unwrap_or_else(|error| format!("{answer:?} (not JSON: {error})"));
    Some(format!("the setup ended: {said}"))
}

#[cfg(test)]
mod tests {
    use halonic_agent_host::WslSetupEnd;
    use serde_json::{Value, json};

    use super::{WslSetupAnswer, answer_of_end, ending_log_line, host_refused};

    #[test]
    fn sandbox_wsl_setup_command_answers_each_ending() {
        let cases = [
            (WslSetupEnd::Done, json!({"outcome": "done"})),
            (
                WslSetupEnd::RestartNeeded,
                json!({"outcome": "restart_needed"}),
            ),
            (WslSetupEnd::Cancelled, json!({"outcome": "cancelled"})),
            (
                WslSetupEnd::Blocked {
                    reason: "virtualisation-off".to_owned(),
                    detail: "d".to_owned(),
                },
                json!({"outcome": "failed", "reason": "virtualisation-off", "details": "d"}),
            ),
            (
                WslSetupEnd::Failed {
                    reason: "other".to_owned(),
                    code: "distro-not-ours".to_owned(),
                    detail: "d".to_owned(),
                },
                json!({"outcome": "failed", "reason": "other", "code": "distro-not-ours", "details": "d"}),
            ),
            (
                WslSetupEnd::Refused {
                    code: "bad-flags".to_owned(),
                    detail: "d".to_owned(),
                },
                json!({"outcome": "failed", "reason": "other", "code": "bad-flags", "details": "d"}),
            ),
            (
                WslSetupEnd::Error {
                    detail: "d".to_owned(),
                },
                json!({"outcome": "failed", "reason": "other", "code": "error", "details": "d"}),
            ),
        ];
        for (end, expected) in cases {
            assert_eq!(serde_json::to_value(answer_of_end(end)).unwrap(), expected);
        }
    }

    #[test]
    fn sandbox_wsl_setup_command_answers_the_shells_own_endings() {
        for (answer, expected) in [
            (WslSetupAnswer::TimedOut, json!({"outcome": "timed_out"})),
            (
                WslSetupAnswer::StillRunning,
                json!({"outcome": "still_running"}),
            ),
            (
                WslSetupAnswer::ImageMissing,
                json!({"outcome": "image_missing"}),
            ),
            (
                WslSetupAnswer::DownloadFailed {
                    part: "image".to_owned(),
                    details: "d".to_owned(),
                },
                json!({"outcome": "download_failed", "part": "image", "details": "d"}),
            ),
            (
                WslSetupAnswer::NotStarted {
                    details: "no".to_owned(),
                },
                json!({"outcome": "not_started", "details": "no"}),
            ),
            (
                WslSetupAnswer::Unanswered { exit_code: Some(3) },
                json!({"outcome": "unanswered", "exitCode": 3}),
            ),
            (
                WslSetupAnswer::Unanswered { exit_code: None },
                json!({"outcome": "unanswered"}),
            ),
        ] {
            assert_eq!(serde_json::to_value(answer).unwrap(), expected);
        }
    }

    #[test]
    fn sandbox_wsl_setup_command_logs_every_ending_but_done() {
        // HAL-22188: the page shows only the reason; the code and details go
        // to the log, or a failed setup on a test runner says nothing why.
        assert_eq!(ending_log_line(&WslSetupAnswer::Done), None);
        let failed = WslSetupAnswer::Failed {
            reason: "distro-missing".to_owned(),
            code: Some("import-failed".to_owned()),
            details: "exit 1: d".to_owned(),
        };
        assert_eq!(
            ending_log_line(&failed).as_deref(),
            Some(
                r#"the setup ended: {"outcome":"failed","reason":"distro-missing","code":"import-failed","details":"exit 1: d"}"#
            )
        );
        assert_eq!(
            ending_log_line(&WslSetupAnswer::TimedOut).as_deref(),
            Some(r#"the setup ended: {"outcome":"timed_out"}"#)
        );
    }

    #[test]
    fn sandbox_wsl_setup_command_says_why_the_host_didnt_start_after_it() {
        assert_eq!(
            serde_json::to_value(host_refused(Some("runtime-missing"), "m".to_owned())).unwrap(),
            json!({"outcome": "failed", "reason": "runtime-missing", "details": "m"})
        );
        assert_eq!(
            serde_json::to_value(host_refused(None, "m".to_owned())).unwrap(),
            json!({"outcome": "failed", "reason": "other", "details": "m"})
        );
    }

    #[test]
    fn sandbox_wsl_setup_command_is_granted_to_the_local_main_window_only() {
        // A remote page, the Studio the computer serves, must never start a
        // setup that imports a distro and installs WSL.
        let text = include_str!("../capabilities/desktop-sandbox-wsl-setup.json");
        let capability: Value = serde_json::from_str(text).expect("the capability is JSON");
        assert_eq!(capability["local"], true);
        assert_eq!(
            capability["windows"],
            json!([
                "main",
                "inbox",
                "messenger",
                "home",
                "code",
                "library",
                "runs",
                "changes"
            ])
        );
        assert!(capability.get("remote").is_none(), "{capability}");
        assert!(capability.get("webviews").is_none(), "{capability}");
        assert_eq!(capability["platforms"], json!(["windows"]));
        assert_eq!(
            capability["permissions"],
            json!(["allow-sandbox-wsl-setup-offered", "allow-sandbox-wsl-setup"])
        );
    }
}
